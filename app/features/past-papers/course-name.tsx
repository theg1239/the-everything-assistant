export const courseGrid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'
export const courseCell =
  'flex h-full min-h-32 w-full flex-col justify-between gap-5 rounded-[22px] bg-background p-5 text-left shadow-lift transition-colors duration-150 hover:bg-popover'

export function CourseName({ code, name }: { code: string; name: string }) {
  return (
    <>
      <span className="text-pretty text-lg leading-snug">{name.toLowerCase()}</span>
      <span className="text-sm tabular-nums text-muted-foreground">{code}</span>
    </>
  )
}
