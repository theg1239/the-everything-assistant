import { Page, PageBar } from '@/components/space'
import { Bones } from '@/components/ui/pending'

export default function HubLoading() {
  return (
    <Page>
      <PageBar title="study hub" />
      <div className="mx-auto w-full max-w-[688px] px-6 pt-8 md:pt-16">
        <Bones of="study hub" widths={[72, 48, 94, 88, 56]} className="bones-page" />
      </div>
    </Page>
  )
}
