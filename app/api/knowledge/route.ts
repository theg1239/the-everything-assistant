import { auth } from '@/lib/auth'
import { getRagPool } from '@/lib/knowledge-tools'
import { handleGetKnowledge } from './handler'

export async function GET() {
  return handleGetKnowledge({ getSession: auth, getRagPool })
}
