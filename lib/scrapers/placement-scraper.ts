import { taskPrompt } from '@/lib/prompts'
import { generateText, Output } from 'ai'
import fs from 'fs/promises'
import path from 'path'
import Papa from 'papaparse'
import * as z from 'zod'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { getModelConfig } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { enforceUserRateLimit } from '@/lib/user-rate-limiter'
import { memoizeAsyncByKey, fetchAsset } from '@/lib/static-data'

interface Company {
  name: string
  placed: number
  avgCTC: string
}

interface RecentOffer {
  company: string
  ctc: string
  date: string
}

interface PlacementData {
  statistics: Record<string, string>
  companies: Company[]
  recentOffers: RecentOffer[]
}

export interface PlacementResponse {
  success: boolean
  year?: string
  data?: PlacementData
  message?: string
  lastUpdated?: string
  error?: string
}

const placementRecordSchema = z.object({
  Reg_No: z.string(),
  Branch: z.string(),
  Company: z.string(),
  CTC: z.string(),
  Month: z.string().optional(),
  Campus: z.string().optional(),
})

type PlacementRecord = z.infer<typeof placementRecordSchema>

function convertCtcToNumeric(ctc: string): number | null {
  if (!ctc) return null
  try {
    const numericString = ctc.replace(/LPA/i, '').trim()
    const value = parseFloat(numericString)
    return isNaN(value) ? null : value
  } catch {
    return null
  }
}

/** CSV text from `public/placements/<fileName>`: the filesystem on Node, the public URL elsewhere. */
async function readPlacementCsv(fileName: string): Promise<string> {
  try {
    return await fs.readFile(path.join(process.cwd(), 'public', 'placements', fileName), 'utf-8')
  } catch (fsError) {
    // No `public/` on the filesystem (Cloudflare Workers, trimmed serverless bundles).
    const response = await fetchAsset(`/placements/${fileName}`)
    if (!response.ok) {
      throw new Error(
        `Could not read placements/${fileName} from disk (${String(fsError)}) or URL (${response.status})`
      )
    }
    return response.text()
  }
}

async function readCsvFile(fileName: string): Promise<PlacementRecord[]> {
  const fileContent = await readPlacementCsv(fileName)
  const result = Papa.parse<unknown>(fileContent, {
    header: true,
    skipEmptyLines: true,
  })
  const records = result.data.flatMap(row => {
    const parsed = placementRecordSchema.safeParse(row)
    return parsed.success ? [parsed.data] : []
  })
  const skipped = result.data.length - records.length
  if (skipped > 0) {
    console.warn(`Skipped ${skipped} malformed placement rows in ${fileName}`)
  }
  return records
}

/**
 * Parsed + de-duplicated offers per CSV, once per instance (the CSVs are static assets).
 * A read failure yields `[]` like before but is not memoised, so the next call retries.
 */
const loadProcessedOffers = memoizeAsyncByKey(async (fileName: string) => {
  const records = await readCsvFile(fileName)
  return preprocessAndFilterData(records)
})

async function getProcessedOffers(fileName: string): Promise<readonly PlacementRecord[]> {
  try {
    return await loadProcessedOffers(fileName)
  } catch (error) {
    console.error(`Error reading or parsing placement CSV ${fileName}:`, error)
    return []
  }
}

function preprocessAndFilterData(records: PlacementRecord[]): PlacementRecord[] {
  const recordsWithNumericCtc: Array<PlacementRecord & { numericCTC: number | null }> = records.map(
    record => ({
      ...record,
      numericCTC: convertCtcToNumeric(record.CTC),
    })
  )

  const sorted = recordsWithNumericCtc.sort((a, b) => {
    if (a.Reg_No !== b.Reg_No) {
      return a.Reg_No.localeCompare(b.Reg_No)
    }
    if (b.numericCTC !== a.numericCTC) {
      return (b.numericCTC ?? 0) - (a.numericCTC ?? 0)
    }
    return a.Company.localeCompare(b.Company)
  })

  const uniqueRecords = new Map<string, PlacementRecord>()
  for (const record of sorted) {
    if (!uniqueRecords.has(record.Reg_No)) {
      uniqueRecords.set(record.Reg_No, record)
    }
  }

  return Array.from(uniqueRecords.values())
}

export async function scrapePlacementInfo(
  year: string = '2024-2025',
  companyFilter?: string,
  combineWitch: boolean = false,
  campus?: 'Vellore' | 'Chennai' | 'Amaravati' | 'Bhopal'
): Promise<PlacementResponse> {
  try {
    const [processedNormalOffers, processedWitchOffers] = await Promise.all([
      getProcessedOffers('google_sheet_data.csv'),
      getProcessedOffers('WITCH-P.csv'),
    ])

    const shouldIncludeWitch = combineWitch || !!campus

    let allOffers: PlacementRecord[] = [...processedNormalOffers]
    if (shouldIncludeWitch) {
      allOffers = [...allOffers, ...processedWitchOffers]
    }

    let processedOffers = allOffers

    if (companyFilter) {
      const filter = companyFilter.toLowerCase()
      processedOffers = processedOffers.filter(offer =>
        offer.Company.toLowerCase().includes(filter)
      )
    }

    if (campus) {
      const campusLower = campus.toLowerCase()
      processedOffers = processedOffers.filter(offer => {
        if (!offer.Campus) return true
        return offer.Campus.toLowerCase().includes(campusLower)
      })
    }

    const totalOffers = processedOffers.length
    const ctcValues = processedOffers.flatMap(o => {
      const value = convertCtcToNumeric(o.CTC)
      return value === null ? [] : [value]
    })

    const highestCTC = ctcValues.length > 0 ? Math.max(...ctcValues) : 0
    const lowestCTC = ctcValues.length > 0 ? Math.min(...ctcValues) : 0
    const averageCTC =
      ctcValues.length > 0 ? ctcValues.reduce((a, b) => a + b, 0) / ctcValues.length : 0

    const sortedCtc = [...ctcValues].sort((a, b) => a - b)
    const mid = Math.floor(sortedCtc.length / 2)
    const medianCTC =
      sortedCtc.length > 0
        ? sortedCtc.length % 2 === 0
          ? ((sortedCtc[mid - 1] ?? 0) + (sortedCtc[mid] ?? 0)) / 2
          : (sortedCtc[mid] ?? 0)
        : 0

    const companyStats = new Map<string, { count: number; ctcSum: number; ctcCount: number }>()
    processedOffers.forEach(offer => {
      const numericCTC = convertCtcToNumeric(offer.CTC)
      const stats = companyStats.get(offer.Company) || { count: 0, ctcSum: 0, ctcCount: 0 }
      stats.count++
      if (numericCTC !== null) {
        stats.ctcSum += numericCTC
        stats.ctcCount++
      }
      companyStats.set(offer.Company, stats)
    })

    const companies: Company[] = Array.from(companyStats.entries())
      .map(([name, { count, ctcSum, ctcCount }]) => ({
        name,
        placed: count,
        avgCTC: ctcCount > 0 ? (ctcSum / ctcCount).toFixed(2) + ' LPA' : 'N/A',
      }))
      .sort((a, b) => b.placed - a.placed)

    const recentOffers: RecentOffer[] = processedOffers.slice(0, 20).map(offer => ({
      company: offer.Company,
      ctc: offer.CTC,
      date: offer.Month || 'N/A',
    }))

    const data: PlacementData = {
      statistics: {
        'Total Offers': totalOffers.toString(),
        'Highest CTC': `${highestCTC.toFixed(2)} LPA`,
        'Lowest CTC': `${lowestCTC.toFixed(2)} LPA`,
        'Average CTC': `${averageCTC.toFixed(2)} LPA`,
        'Median CTC': `${medianCTC.toFixed(2)} LPA`,
        Companies: companyStats.size.toString(),
      },
      companies: companies.slice(0, 50),
      recentOffers,
    }

    return {
      success: true,
      year,
      data,
      message: `Retrieved placement information for ${year}`,
      lastUpdated: new Date().toISOString(),
    }
  } catch (err) {
    console.error('Placement scraper error:', err)
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      message: 'Unable to fetch placement information. Please try again later.',
    }
  }
}

const placementParseSchema = z.object({
  success: z.boolean(),
  formatted_content: z.string(),
  summary: z.string(),
})

export type ParsedPlacementData = z.infer<typeof placementParseSchema> & { error?: string }

export async function parsePlacementData(
  rawData: Pick<PlacementResponse, 'data' | 'year'>,
  userId: string,
  userContext: string = '',
  abortSignal?: AbortSignal
): Promise<ParsedPlacementData> {
  try {
    await enforceUserRateLimit(userId)
    const result = await generateText({
      model: languageModel('placementFormatter'),
      providerOptions: providerOptions('placementFormatter'),
      output: Output.object({ schema: placementParseSchema }),
      ...taskPrompt('placement', { ...rawData, user: userContext }),
      abortSignal,
    })

    await saveTokenUsage({
      userId,
      model: getModelConfig('placementFormatter').modelId,
      ...normalizeTokenUsage(result.usage),
      meta: { type: 'placement' },
    })
    return result.output
  } catch (error) {
    console.error('Error parsing Placement data with AI SDK:', error)
    return {
      success: false,
      error: 'Failed to parse Placement data',
      formatted_content: 'Unable to parse the placement data at this time.',
      summary: 'Parsing failed',
    }
  }
}
