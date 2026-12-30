import { Page, PageBar } from '@/components/space'
import { Bones } from '@/components/ui/pending'

export function PagePending({ title }: { title: string }) {
  return (
    <Page>
      <PageBar title={title} />
      <div className="mx-auto w-full max-w-[43rem] px-6 pt-8 md:pt-16">
        <Bones of={title} widths={[72, 48, 94, 88, 56]} className="bones-page" />
      </div>
    </Page>
  )
}
