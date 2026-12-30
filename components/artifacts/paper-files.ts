/** Number files before filtering or pagination, so a link keeps its label across views. */
export function fileNumbers<T>(
  papers: T[],
  label: (paper: T) => string,
  url: (paper: T) => string
) {
  const numbers = new Map<string, string>()
  for (const group of Map.groupBy(papers, label).values()) {
    if (group.length < 2) continue
    group
      .map(url)
      .sort()
      .forEach((link, i) => numbers.set(link, 'file ' + (i + 1)))
  }
  return numbers
}
