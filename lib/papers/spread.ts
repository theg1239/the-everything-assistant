import type { Paper } from './search'

export function spread<T extends Pick<Paper, 'examType' | 'year'>>(papers: T[], room: number) {
  const exams = [...Map.groupBy(papers, ({ examType }) => examType).values()]
  const picked = new Set<T>()
  for (let at = 0; picked.size < Math.min(room, papers.length); at++)
    for (const paper of exams.flatMap(exam => exam.slice(at, at + 1)))
      if (picked.size < room) picked.add(paper)
  return papers.filter(paper => picked.has(paper))
}
