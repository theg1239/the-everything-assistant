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

function MealList({ menu }: { menu: Meals }) {
  const rows = MEAL_ORDER.flatMap(meal => {
    const text = normalizeMeal(menu[meal])
    return text ? [[meal, text] as const] : []
  })
  if (!rows.length) {
    return <p className="text-sm text-muted-foreground">this menu isn’t out yet</p>
  }
  return (
    <dl className="grid gap-2 text-sm">
      {rows.map(([meal, text]) => (
        <div key={meal} className="grid grid-cols-[76px_1fr] gap-2">
          <dt className="text-muted-foreground">{meal}</dt>
          <dd className="text-pretty leading-relaxed">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

function DayAcrossHostels({
  mens,
  ladies,
}: {
  mens: Meals | undefined
  ladies: Meals | undefined
}) {
  if (!mens && !ladies) {
    return <p className="text-sm text-muted-foreground">this menu isn’t out yet</p>
  }
  if (sameMeals(mens, ladies)) {
    return (
      <div className="grid gap-2">
        <p className="text-xs text-muted-foreground">men’s hostel and ladies hostel</p>
        <MealList menu={mens!} />
      </div>
    )
  }
  const byHostel: Record<HostelKey, Meals | undefined> = { mens, ladies }
  return (
    <div className="grid gap-4">
      {HOSTELS.map(({ key, name }) => {
        const menu = byHostel[key]
        if (!menu) return null
        return (
          <div key={key} className="grid gap-1.5">
            <p className="text-xs text-muted-foreground">{name}</p>
            <MealList menu={menu} />
          </div>
        )
      })}
    </div>
  )
}

export function MessWeekSchedule({
  today,
  weeks,
}: {
  today: string
  weeks: { mens: Record<string, Meals>; ladies: Record<string, Meals> }
}) {
  const laterDays = [...new Set([...Object.keys(weeks.mens), ...Object.keys(weeks.ladies)])]
    .filter(day => day > today)
    .sort()

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <h2 className="text-lg font-light tracking-[-0.02em]">today, {formatDayLabel(today)}</h2>
        <DayAcrossHostels mens={weeks.mens[today]} ladies={weeks.ladies[today]} />
      </div>
      {laterDays.length > 0 ? (
        <div className="grid gap-6">
          <h2 className="text-lg font-light tracking-[-0.02em]">the days ahead</h2>
          {laterDays.map(day => (
            <div key={day} className="grid gap-3">
              <h3 className="text-base font-light text-foreground">{formatDayLabel(day)}</h3>
              <DayAcrossHostels mens={weeks.mens[day]} ladies={weeks.ladies[day]} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">the menu after today isn’t out yet</p>
      )}
    </div>
  )
}
