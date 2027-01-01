import type { ReactNode } from 'react'
import { Space } from '@/components/space-shell'
import '@/components/planner/planner.css'

export default function SpaceLayout({ children }: { children: ReactNode }) {
  return <Space>{children}</Space>
}
