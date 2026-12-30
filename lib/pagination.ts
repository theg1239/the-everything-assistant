import * as z from 'zod'

const integer = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative())
const size = integer.pipe(z.int().positive()).transform(n => Math.min(n, 100))

export function pagination(defaultSize: number) {
  return z.object({
    limit: size.default(defaultSize),
    offset: integer.pipe(z.int().max(2147483647)).default(0),
    q: z.string().trim().max(256).optional(),
  })
}

export const memoryPagination = z.object({
  page: integer.pipe(z.int().min(1).max(21474836)).default(1),
  pageSize: size.default(20),
})
