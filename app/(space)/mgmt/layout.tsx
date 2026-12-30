import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { MgmtTabs } from '@/components/mgmt/tabs'
import { Page, PageBar } from '@/components/space'
import { requireAdmin } from '@/lib/mgmt/admin'

export const metadata: Metadata = { title: 'control room', robots: { index: false } }

export default async function MgmtLayout({ children }: { children: ReactNode }) {
  await requireAdmin()
  return (
    <Page>
      <PageBar title="control room" />
      <div className="flex min-h-0 flex-1 flex-col">
        <MgmtTabs />
        <div data-mgmt="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-[54rem] px-5 pb-28 pt-6 md:px-10">{children}</div>
        </div>
      </div>
    </Page>
  )
}
