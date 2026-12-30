const TRIES = 8

export async function waitForFile(request: Request, url: URL, pause = 1000) {
  if (request.method !== 'GET' || !url.pathname.startsWith('/_next/static/')) return null
  const tries = Number(url.searchParams.get('again') ?? 0)
  if (!(tries >= 0 && tries < TRIES)) return null
  await new Promise(done => setTimeout(done, pause))
  return new Response(null, {
    status: 307,
    headers: { Location: `${url.pathname}?again=${tries + 1}`, 'Cache-Control': 'no-store' },
  })
}
