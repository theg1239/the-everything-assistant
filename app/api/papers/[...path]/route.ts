import { openPaper } from '@/lib/papers/files'

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const paper = await openPaper((await params).path.join('/'), request.signal)
    if (!paper) return new Response('not found', { status: 404 })
    return new Response(paper, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    })
  } catch (error) {
    console.error('Could not open a paper', error)
    return new Response('try again', { status: 502 })
  }
}
