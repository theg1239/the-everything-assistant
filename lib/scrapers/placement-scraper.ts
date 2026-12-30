import { taskPrompt } from '@/lib/prompts'
import { generateText, Output } from 'ai'
import fs from 'fs/promises'
import path from 'path'
import Papa from 'papaparse'
import * as z from 'zod'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { modelRegistry } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { enforceUserRateLimit } from '@/lib/user-rate-limiter'
import { memoizeAsync, fetchAsset } from '@/lib/static-data'

interface Company {
  name: string
  offers: number
  students: number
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
  coverage?: string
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

const companyName = (value: string) => value.replace(/\s+/g, ' ').trim()

function salaries(offers: PlacementRecord[]) {
  return offers.map(o => parseFloat(o.CTC)).filter(Number.isFinite)
}

const average = (values: number[]) =>
  values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) + ' LPA' : 'N/A'

const students = (offers: PlacementRecord[]) => new Set(offers.map(o => o.Reg_No)).size

/** CSV text from `public/placements/<fileName>`: the filesystem on Node, the public URL elsewhere. */
async function readPlacementCsv(fileName: string): Promise<string> {
  try {
    // The spreadsheet uses single-byte nonbreaking spaces between words.
    return await fs.readFile(path.join(process.cwd(), 'public', 'placements', fileName), 'latin1')
  } catch (fsError) {
    // No `public/` on the filesystem (Cloudflare Workers, trimmed serverless bundles).
    const response = await fetchAsset(`/placements/${fileName}`)
    if (!response.ok) {
      throw new Error(
        `Could not read placements/${fileName} from disk (${String(fsError)}) or URL (${response.status})`
      )
    }
    return Buffer.from(await response.arrayBuffer()).toString('latin1')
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

const loadOffers = memoizeAsync(async () => {
  const sources = await Promise.all(['google_sheet_data.csv', 'WITCH-P.csv'].map(readCsvFile))
  const unique = new Map<string, PlacementRecord>()
  for (const row of sources.flat()) {
    const Company = companyName(row.Company)
    if (!row.Reg_No || !Company) continue
    // The same offer can appear in more than one monthly update.
    const key = [row.Reg_No, Company.toLowerCase(), row.CTC.trim()].join('\0')
    if (!unique.has(key)) unique.set(key, { ...row, Company })
  }
  return [...unique.values()]
})

export async function scrapePlacementInfo(
  year?: string,
  companyFilter?: string,
  campus?: 'Vellore' | 'Chennai' | 'Amaravati' | 'Bhopal'
): Promise<PlacementResponse> {
  try {
    const all = await loadOffers()
    const filter = companyName(companyFilter ?? '').toLowerCase()
    const matches = all.filter(
      offer =>
        offer.Company.toLowerCase().includes(filter) &&
        (!campus || offer.Campus?.endsWith(' - ' + campus))
    )
    // WITCH-P has no dates. Include it only when no period was requested.
    const offers = year
      ? matches.filter(({ Month }) => {
          if (!Month) return false
          if (/^\d{4}$/.test(year)) return Month.endsWith(' ' + year)
          const date = new Date('1 ' + Month + ' UTC')
          const start = date.getUTCFullYear() - Number(date.getUTCMonth() < 6)
          return (
            year === start + '-' + (start + 1) || year === start + '-' + String(start + 1).slice(-2)
          )
        })
      : matches
    if (!offers.length) {
      return {
        success: true,
        year,
        message: year ? `no placement data for ${year}` : 'no offers found',
        data: { statistics: { 'Total Offers': '0' }, companies: [], recentOffers: [] },
      }
    }

    const ctc = salaries(offers).sort((a, b) => a - b)
    const mid = Math.floor(ctc.length / 2)
    const grouped = Map.groupBy(offers, o => o.Company)
    const companies = Array.from(grouped, ([name, rows]) => ({
      name,
      offers: rows.length,
      students: students(rows),
      avgCTC: average(salaries(rows)),
    })).sort((a, b) => b.offers - a.offers)

    const unknown = offers.filter(o => !o.Campus).length
    const undated = offers.filter(o => !o.Month).length
    const years = [...new Set(offers.flatMap(o => o.Month?.slice(-4) ?? []))].sort()
    const coverage = [year || years.join(', '), undated && `${undated} undated offers`]
      .filter(Boolean)
      .join(' · ')
    const data: PlacementData = {
      statistics: {
        'Total Offers': String(offers.length),
        'Distinct Students': String(students(offers)),
        ...(unknown && { 'Unknown Campus': String(unknown) }),
        Companies: String(companies.length),
        ...(ctc.length && {
          'Highest CTC': ctc.at(-1)!.toFixed(2) + ' LPA',
          'Lowest CTC': ctc[0]!.toFixed(2) + ' LPA',
          'Average CTC': average(ctc),
          'Median CTC': average(ctc.slice(ctc.length % 2 ? mid : mid - 1, mid + 1)),
        }),
      },
      companies: companies.slice(0, 50),
      recentOffers: offers.slice(0, 20).map(offer => ({
        company: offer.Company,
        ctc: offer.CTC,
        date: offer.Month || 'unknown',
      })),
    }

    return {
      success: true,
      year,
      coverage,
      data,
      message: coverage,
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
      model: await languageModel('placementFormatter'),
      providerOptions: await providerOptions('placementFormatter'),
      output: Output.object({ schema: placementParseSchema }),
      ...taskPrompt('placement', { ...rawData, user: userContext }),
      abortSignal,
    })

    await saveTokenUsage({
      userId,
      model: modelRegistry.placementFormatter.modelId,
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
