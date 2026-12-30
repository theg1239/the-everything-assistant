const HOUR = 3_600_000
const CAMPUS_OFFSET = 5.5 * HOUR

/** One greeting an hour, on campus time, so the server and the browser agree before it is painted. */
function greetingFor(now: number) {
  const campus = new Date(now + CAMPUS_OFFSET)
  const hour = campus.getUTCHours()
  const dayOfWeek = campus.getUTCDay()
  const pick = (options: string[]) =>
    options[Math.floor((now + CAMPUS_OFFSET) / HOUR) % options.length]!

  if (hour >= 5 && hour < 12) {
    const morningGreetings = [
      'hey',
      'rise and grind',
      'wakey wakey',
      'good morning',
      'early bird',
      'bright and early',
      'dawn patrol',
      "sun's up",
      'coffee time',
      'morning magic',
      'breakfast time',
      'sunrise vibes',
      'fresh start',
      "let's go",
      'new day energy',
      'morning champion',
      hour < 7 ? 'wow, early riser' : 'perfect timing',
      dayOfWeek === 1 ? 'monday warrior' : 'morning superstar',
    ]
    return pick(morningGreetings)
  } else if (hour >= 12 && hour < 17) {
    const afternoonGreetings = [
      'hey',
      'good afternoon',
      'midday magic',
      'lunch break',
      'sunny vibes',
      'peak mode',
      'post-lunch energy',
      'afternoon excellence',
      'halfway there',
      'sunshine time',
      'afternoon adventure',
      'crushing it',
      'siesta time',
      'energy surge',
      'prime time',
      'golden hours',
      hour === 12 ? "lunch o'clock" : 'afternoon momentum',
      dayOfWeek >= 1 && dayOfWeek <= 5 ? 'weekday warrior' : 'weekend bliss',
    ]
    return pick(afternoonGreetings)
  } else if (hour >= 17 && hour < 22) {
    const eveningGreetings = [
      'hey',
      'golden hour',
      'winding down',
      'sunset vibes',
      'evening mode',
      'dinner time',
      'twilight hours',
      'end of day',
      'relaxation time',
      'evening adventure',
      'prime time',
      'after work',
      'golden vibes',
      'evening energy',
      'night is young',
      'twilight magic',
      hour >= 19 ? 'late evening' : 'early evening',
      dayOfWeek === 5 ? 'friday freedom' : 'evening momentum',
    ]
    return pick(eveningGreetings)
  } else {
    if (dayOfWeek === 5 || dayOfWeek === 6) {
      const weekendNightGreetings = [
        'hey',
        'weekend warrior',
        'party mode',
        'friday night',
        'weekend vibes',
        'night life',
        'midnight magic',
        'weekend energy',
        'living it up',
        'freedom feels',
        'saturday night',
        'weekend mode',
        'night owl hours',
      ]
      return pick(weekendNightGreetings)
    }

    const nightGreetings = [
      'hey',
      'night owl',
      'midnight warrior',
      'burning midnight oil',
      'late night legend',
      'vampire hours',
      'moon child',
      'nocturnal genius',
      'after hours',
      'team no sleep',
      'night shift',
      'darkness mode',
      'midnight productivity',
      'insomniac life',
      'night time',
      'owl hours',
      hour >= 2 && hour < 5 ? 'seriously, sleep maybe' : 'night excellence',
      hour >= 3 ? 'dedication level: max' : 'night owl extraordinaire',
    ]
    return pick(nightGreetings)
  }
}

export function Greeting({ name }: { name?: string | null }) {
  const greeting = greetingFor(Date.now())
  const first = name?.split(' ')[0]?.toLowerCase()
  const plain = greeting === 'hey'
  return (
    <h1
      className="rise px-4 py-8 text-center text-4xl font-light tracking-tight text-balance md:text-5xl"
      suppressHydrationWarning
    >
      {greeting}
      {first && (
        <span className={plain ? '' : 'max-md:hidden'}>{(plain ? ' ' : ', ') + first}</span>
      )}
      !
    </h1>
  )
}
