import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { publicLookup, tooManyLookups } from '@/lib/public-lookup'
import { EXAM_TYPES } from '@/lib/scrapers/exam-type'
import { searchPapers } from '@/lib/papers/search'
import { isCourseCodeFormat, normalizeCourseCode, searchCourseCatalog } from '@/lib/course-map'

export const runtime = 'nodejs'

const courseKeys = ['courseCode', 'subject', 'course', 'q', 'query']
const examKeys = ['examType', 'exam']
const allowedKeys = new Set([...courseKeys, ...examKeys, 'year'])
const filters = z.object({
  courseInput: z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9 &+.,:()/-]+$/)
    .trim()
    .min(1),
  examType: z
    .string()
    .max(10)
    .trim()
    .toLowerCase()
    .transform(value => value.replace(/^cat[ -]/, 'cat'))
    .pipe(z.enum(EXAM_TYPES))
    .optional(),
  year: z
    .string()
    .regex(/^(?:19|20)\d{2}$/)
    .optional(),
})

/**
 * GET /api/public/papers/search?courseCode=BCSE302L[&examType=cat1][&year=2023]
 *
 * `courseCode` (aliases: subject, course, q, query) is either an exact course code, or text that is
 * substring-matched (case-insensitive) against catalog codes and titles. A search with exactly one
 * catalog match uses that course; several matches return 400 `ambiguous_course` with
 * `candidates` so the caller can retry with an exact code. No nickname/acronym resolution.
 */
export async function GET(req: NextRequest) {
  const started = Date.now()
  try {
    const { searchParams } = new URL(req.url)
    const courses = courseKeys.flatMap(key => searchParams.getAll(key))
    const exams = examKeys.flatMap(key => searchParams.getAll(key))
    const invalid = () =>
      NextResponse.json({ success: false, error: 'invalid_filters' }, { status: 400 })
    if (
      req.url.length > 1024 ||
      [...searchParams.keys()].some(key => !allowedKeys.has(key)) ||
      courses.length > 1 ||
      exams.length > 1 ||
      searchParams.getAll('year').length > 1
    )
      return invalid()
    if (!courses.length) {
      return NextResponse.json(
        {
          success: false,
          error: 'course_code_required',
          message: 'Provide a course code, or part of a course title to search the catalog.',
        },
        { status: 400 }
      )
    }

    const parsed = filters.safeParse({
      courseInput: courses[0],
      examType: exams[0],
      year: searchParams.get('year') ?? undefined,
    })
    if (!parsed.success) return invalid()
    const { courseInput, examType, year } = parsed.data

    let resolvedCourseCode = normalizeCourseCode(courseInput)
    if (!isCourseCodeFormat(resolvedCourseCode)) {
      const { total, results: candidates } = searchCourseCatalog(courseInput)
      const [onlyMatch] = candidates
      if (total === 1 && onlyMatch) {
        resolvedCourseCode = onlyMatch.code
      } else {
        return NextResponse.json(
          {
            success: false,
            error: total > 1 ? 'ambiguous_course' : 'unresolved_course_code',
            input: courseInput,
            message:
              total > 1
                ? `"${courseInput}" matches ${total} catalog courses; retry with one of the candidate course codes.`
                : `No catalog course code or title contains "${courseInput}".`,
            candidates,
            suggestions: [
              'Use the exact VIT course code (e.g., BCSE302L)',
              'Pick a course code from `candidates`',
            ],
          },
          { status: 400 }
        )
      }
    }

    const result = await publicLookup(
      req,
      'papers',
      [resolvedCourseCode, examType ?? '', year ?? ''],
      async () => {
        const data = await searchPapers('public', resolvedCourseCode, examType, year)
        if (data.sourceErrors.length) return { data, ttl: data.papers.length ? 60 : 0 }
        return { data, ttl: data.papers.length ? 3 * 3600 : 300 }
      }
    )
    if (!result) return tooManyLookups()
    const { papers, sources, sourceErrors } = result
    if (!papers.length && sourceErrors.length) {
      return NextResponse.json(
        {
          success: false,
          error: 'incomplete_search',
          papers,
          sources,
          sourceErrors,
          message: 'Some paper sources are unavailable. Please try again later.',
        },
        { status: 503 }
      )
    }
    const elapsedMs = Date.now() - started

    if (papers.length === 0) {
      return NextResponse.json({
        success: false,
        courseCode: resolvedCourseCode,
        examType: examType || null,
        year: year || null,
        papers: [],
        totalFound: 0,
        sources,
        sourceErrors,
        elapsedMs,
        message: `No papers found for ${resolvedCourseCode}${examType ? ' (' + examType + ')' : ''}${year ? ' ' + year : ''}.`,
        suggestions: [
          'Try removing examType or year filters',
          'Verify the course code format',
          'Try again later (sources may be temporarily unavailable)',
        ],
      })
    }

    return NextResponse.json({
      success: true,
      courseCode: resolvedCourseCode,
      examType: examType || null,
      year: year || null,
      totalFound: papers.length,
      papers,
      sources: Array.from(new Set(sources)),
      sourceErrors: sourceErrors.length ? sourceErrors : undefined,
      elapsedMs,
      message: `Found ${papers.length} paper(s) for ${resolvedCourseCode}${examType ? ' (' + examType + ')' : ''}${year ? ' ' + year : ''}.`,
    })
  } catch (error) {
    console.error('[public/papers/search] failed:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'internal_error',
        message: 'Unable to complete the search safely. Please try again later.',
      },
      { status: 500 }
    )
  }
}
