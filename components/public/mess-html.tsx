import { HOSTELS, MEAL_ORDER, type HostelKey } from '@/app/features/mess-menu/messes'

type Meals = Record<string, string[]>

const formatDayLabel = (day: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
    .format(Date.parse(day))
    .toLowerCase()

function normalizeMeal(items: readonly string[] | undefined): string {
  return (items ?? [])
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
    .join(', ')
}

function sameMeals(a: Meals | undefined, b: Meals | undefined): boolean {
  if (!a || !b) return false
  return MEAL_ORDER.every(meal => normalizeMeal(a[meal]) === normalizeMeal(b[meal]))
}

function MealList({ menu, wide }: { menu: Meals; wide?: boolean }) {
  const rows = MEAL_ORDER.flatMap(meal => {
    const text = normalizeMeal(menu[meal])
    return text ? [[meal, text] as const] : []
  })
  return (
    <dl className={wide ? 'grid gap-5 text-[1.0625rem]' : 'grid gap-3.5'}>
      {rows.map(([meal, text]) => (
        <div key={meal} className={wide ? 'grid gap-x-4 sm:grid-cols-[6rem_1fr]' : ''}>
          <dt className="text-[.9375rem] leading-relaxed text-muted-foreground">{meal}</dt>
          <dd className="text-pretty leading-relaxed">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

function Day({
  menus,
  none = '',
  wide,
}: {
  menus: Record<HostelKey, Meals | undefined>
  none?: string
  wide?: boolean
}) {
  if (sameMeals(menus.mens, menus.ladies)) return <MealList menu={menus.mens!} wide={wide} />
  const out = HOSTELS.flatMap(({ key, name }) => {
    const menu = menus[key]
    return menu ? [{ key, name, menu }] : []
  })
  if (!out.length) return <p className="text-muted-foreground">{none}</p>
  return (
    <div className="grid gap-7">
      {out.map(({ key, name, menu }) => (
        <div key={key}>
          <p className="mb-2 font-medium">{name}</p>
          <MealList menu={menu} wide={wide} />
        </div>
      ))}
    </div>
  )
}

export function MessWeekSchedule({
  today,
  weeks,
}: {
  today: string
  weeks: Record<HostelKey, Record<string, Meals> | undefined>
}) {
  const on = (day: string) => ({ mens: weeks.mens?.[day], ladies: weeks.ladies?.[day] })
  const laterDays = [
    ...new Set([...Object.keys(weeks.mens ?? {}), ...Object.keys(weeks.ladies ?? {})]),
  ]
    .filter(day => day > today)
    .sort()

  return (
    <>
      <h2 className="mb-6 text-[1.75rem] font-light tracking-[-0.035em]">
        today, {formatDayLabel(today)}
      </h2>
      <Day
        menus={on(today)}
        none={weeks.mens || weeks.ladies ? 'today’s menu isn’t out yet' : 'could not load the menu'}
        wide
      />
      {laterDays.length > 0 ? (
        <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2">
          {laterDays.map(day => (
            <section key={day}>
              <h2 className="mb-3 text-[1.375rem] font-light tracking-[-0.03em]">
                {formatDayLabel(day)}
              </h2>
              <Day menus={on(day)} />
            </section>
          ))}
        </div>
      ) : (
        (weeks.mens?.[today] || weeks.ladies?.[today]) && (
          <p className="mt-10 text-muted-foreground">the menu after today isn’t out yet</p>
        )
      )}
    </>
  )
}
