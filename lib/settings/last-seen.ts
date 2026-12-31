type Rows = { key: string; value: unknown }[]

const address = 'https://settings.invalid/shown'
const shown = ['features', 'planner', 'notice']

const open = () => (typeof caches === 'undefined' ? null : caches.open('settings'))

export async function lastSeen(): Promise<Rows | null> {
  try {
    const copy = await (await open())?.match(address)
    return copy ? await copy.json() : null
  } catch {
    console.warn('[settings] the last copy could not be read')
    return null
  }
}

export async function keepSeen(rows: Rows) {
  try {
    await (
      await open()
    )?.put(
      address,
      Response.json(
        rows.filter(({ key }) => shown.includes(key)),
        { headers: { 'Cache-Control': 'public, max-age=604800' } }
      )
    )
  } catch {
    console.warn('[settings] the copy could not be kept')
  }
}
