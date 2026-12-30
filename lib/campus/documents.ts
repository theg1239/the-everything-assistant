export type CampusDocument = {
  kind: 'assignment' | 'syllabus' | 'lecture'
  course: string
  /** The deadline id, course code for a syllabus, or exact lecture topic. */
  id: string
}

export async function readCampusDocument(_userId: string, _request: CampusDocument): Promise<string | null> {
  return null
}
