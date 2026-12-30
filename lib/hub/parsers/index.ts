import type { HubVTOPCommand } from '@/types/hub'
import { campusPart } from '@/lib/campus/normalize'
import { campusSnapshot } from '@/lib/campus/snapshot'
import { parseGrades } from './grades'
import { parseHostel } from './hostel'

export function parseHubCommandResult(command: HubVTOPCommand, payload: unknown) {
  const part = campusPart(command)
  if (part) return campusSnapshot(part, payload, new Date())?.snapshot ?? null
  if (command === 'grades') return parseGrades(payload)
  if (command === 'hostel') return parseHostel(payload)
  return null
}
