const site = 'https://www.everything-assistant.com'
const key = 'bdcc6c1bbe0eecdd448e9c27eb173ab3'

const sitemap = await fetch(site + '/sitemap.xml', { signal: AbortSignal.timeout(20_000) })
if (!sitemap.ok) throw new Error('the sitemap answered ' + sitemap.status)
const urlList = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)
const told = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(site).host, key, urlList }),
  signal: AbortSignal.timeout(20_000),
})
console.log(urlList.length + ' pages sent, answered ' + told.status)
if (!told.ok) throw new Error((await told.text()) || 'refused')
