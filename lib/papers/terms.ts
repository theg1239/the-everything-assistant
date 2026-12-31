export async function everyTerm<T>(terms: string[], find: (term: string) => Promise<T[]>) {
  const pages = await Promise.allSettled(terms.map(find))
  const found = pages.flatMap(page => (page.status === 'fulfilled' ? [page.value] : []))
  if (terms.length && !found.length) throw new Error('No search was answered')
  return { rows: found.flat(), whole: found.length === pages.length }
}
