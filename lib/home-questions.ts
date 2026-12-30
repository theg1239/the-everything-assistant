'use client'

import { readHomeQuestions } from '@/app/actions/home'

type Questions = Promise<string[] | null>
const KEPT_FOR = 10 * 60_000
let kept: { at: number; questions: Questions } | undefined

export function keepQuestions(questions: Questions) {
  kept = { at: Date.now(), questions }
}

export function latestQuestions(): Questions {
  if (!kept || Date.now() - kept.at > KEPT_FOR)
    keepQuestions(
      readHomeQuestions().then(
        result => (result.ok ? result.data : null),
        () => null
      )
    )
  return kept!.questions
}
