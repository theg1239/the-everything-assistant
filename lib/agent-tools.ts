import { asSchema, tool, type ToolSet } from 'ai'
import * as z from 'zod'
import { getToolExecutor, ToolInputError } from '@/app/api/chat/lib/tool-helpers'
import { campusBrief } from '@/lib/campus/brief'
import { readCampus } from '@/lib/campus/store'
import { createVITTools } from '@/lib/tools'
import { taskCard } from '@/lib/vtop-contract'
import { modelView } from '@/lib/vtop-tool'
import type { AgentToolEntry } from '@/types/api/agent-tools'

type AgentTool = {
  title: string
  description: string
  untrusted: boolean
  tool: ToolSet[string]
  show?: (output: unknown) => unknown
}

const notLinked =
  'VTOP is not linked to this account, or nothing has been read yet. The student can link it in settings.'

const savedRecords = (userId: string) =>
  tool({
    inputSchema: z.object({}),
    execute: async () => {
      const state = await readCampus(userId)
      return (state.linked && campusBrief(state, new Date())) || notLinked
    },
  })

function vtopRecord(output: unknown) {
  const { status, message, matches, data } = modelView(taskCard.parse(output))
  return status === 'select'
    ? { status, message: 'Ask again with one of these, by its full name.', matches }
    : { status, message, data }
}

export function agentTools(userId: string): Record<string, AgentTool> {
  const shared = createVITTools(userId)
  return {
    read_my_records: {
      title: 'my records',
      description:
        'The signed-in student’s records as last read from VTOP: today’s classes, weekly timetable, attendance and how many classes can be missed, marks, assignments due, exams with venue and seat, CGPA, leave, library dues and class messages. Instant, and it does not open VTOP. readAt says when each part was read and outOfDate lists parts that may have changed. Start here for anything about the student.',
      untrusted: true,
      tool: savedRecords(userId),
    },
    check_vtop: {
      title: 'check VTOP',
      description:
        'Opens VTOP, the university portal, for one record that read_my_records lacks or lists as outOfDate, or for an earlier semester. Takes up to a minute. VTOP is read gently: asking again within ten minutes returns the same copy. grades are for one semester, da is assignment deadlines, msg is class messages, exams has date, time, venue and seat.',
      untrusted: true,
      tool: shared.queryVTOP,
      show: vtopRecord,
    },
    search_campus_guide: {
      title: 'campus guide',
      description:
        'Searches the campus guide for rules, dates, fees, hostels, clubs, exams, grading and other public facts about VIT Vellore.',
      untrusted: false,
      tool: shared.knowledgeBase,
    },
    search_student_opinions: {
      title: 'what students say',
      description:
        'Finds what students say from experience: advice, opinions and how things work in practice. Each note has how many agreed and disagreed, its month and a link.',
      untrusted: true,
      tool: shared.studentExperience,
    },
    find_past_papers: {
      title: 'past papers',
      description:
        'Finds previous exam papers of one course by its code or name, filtered by exam, year and term, with links to the PDFs. When nothing fits, instead lists what does exist.',
      untrusted: true,
      tool: shared.findPastPapers,
    },
    find_syllabus: {
      title: 'syllabus',
      description: 'Finds the syllabus PDF of one course by its code or name.',
      untrusted: false,
      tool: shared.getSyllabus,
    },
    find_faculty: {
      title: 'faculty',
      description:
        'Finds staff by name, department or school, with their room, email and profile. Names match in any order.',
      untrusted: false,
      tool: shared.getFacultyInfo,
    },
    find_course_sections: {
      title: 'course sections',
      description:
        'Lists who teaches a course this semester, with slots and rooms, as published for course registration. It does not know who is enrolled or how many seats are left.',
      untrusted: false,
      tool: shared.getCourseInfo,
    },
    read_mess_menu: {
      title: 'mess menu',
      description: 'The hostel mess menu for one date, by hostel, mess type and meal.',
      untrusted: false,
      tool: shared.getMessMenu,
    },
  }
}

export function listAgentTools(userId: string): Promise<AgentToolEntry[]> {
  return Promise.all(
    Object.entries(agentTools(userId)).map(async ([name, entry]) => ({
      name,
      title: entry.title,
      description: entry.description,
      untrusted: entry.untrusted,
      inputSchema: z
        .record(z.string(), z.json())
        .parse(JSON.parse(JSON.stringify(await asSchema(entry.tool.inputSchema).jsonSchema))),
    }))
  )
}

export async function runAgentTool(
  userId: string,
  name: string,
  input: unknown,
  signal?: AbortSignal
): Promise<string> {
  const entries = agentTools(userId)
  const entry = Object.hasOwn(entries, name) ? entries[name] : undefined
  const execute = entry && getToolExecutor({ [name]: entry.tool }, name)
  if (!execute) throw new ToolInputError(name)
  const toolCallId = `agent-${crypto.randomUUID()}`
  const output = await execute(input, toolCallId, signal)
  if (entry.show) return JSON.stringify(entry.show(output))
  const part = await entry.tool.toModelOutput?.({ toolCallId, input, output })
  return part?.type === 'text' ? part.value : JSON.stringify(output)
}
