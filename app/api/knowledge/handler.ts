import { NextResponse } from 'next/server'

interface KnowledgeSession {
  user?: {
    id?: string | null
  } | null
}

interface KnowledgePoolClient {
  query: (sql: string) => Promise<{ rows: unknown[] }>
  release: () => void
}

interface KnowledgePool {
  connect: () => Promise<KnowledgePoolClient>
}

export interface KnowledgeHandlerDeps {
  getSession: () => Promise<KnowledgeSession | null>
  getRagPool: () => Promise<KnowledgePool>
}

export async function handleGetKnowledge({
  getSession,
  getRagPool,
}: KnowledgeHandlerDeps): Promise<NextResponse> {
  try {
    const session = await getSession()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const pool = await getRagPool()
    const client = await pool.connect()
    try {
      const { rows } = await client.query(
        'SELECT id, chunk, metadata FROM vit_rag_chunks ORDER BY id'
      )
      return NextResponse.json(rows, { headers: { 'Cache-Control': 'private, no-store' } })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('[api/knowledge] Error fetching knowledge base chunks:', error)
    return NextResponse.json(
      { error: 'Failed to fetch knowledge base content.' },
      { status: 500 }
    )
  }
}
