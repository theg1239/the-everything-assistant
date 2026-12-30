const zone = 'Asia/Kolkata'

export function waitLabel(wait: number) {
  if (wait <= 0) return 'now'
  const hours = Math.floor(wait / 60)
  const rest = wait % 60
  return ['in', hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ')
}

/** The storey in a room such as "SJT 402" or "TT G05"; ground is 0. */
export function floorOf(room?: string) {
  const match = room?.match(/(G|\d{1,2})\d{2}[A-Z]?\b/i)?.[1]
  return match === undefined ? undefined : Number(match) || 0
}

export function timestamp(date: Date) {
  return date
    .toLocaleString('en-US', {
      timeZone: zone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
    .toLowerCase()
}
