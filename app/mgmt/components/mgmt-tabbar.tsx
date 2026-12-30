'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Database, Pulse, Send, Users } from '@/components/icons'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import type { MgmtTab } from '../types'

const tabs: { id: MgmtTab; label: string; icon: typeof Pulse }[] = [
  { id: 'overview', label: 'overview', icon: Pulse },
  { id: 'tokens', label: 'token usage', icon: Pulse },
  { id: 'broadcasts', label: 'broadcasts', icon: Send },
  { id: 'stats', label: 'stats', icon: Database },
  { id: 'users', label: 'users', icon: Users },
]

const isMgmtTab = (value: string): value is MgmtTab => tabs.some(t => t.id === value)

interface MgmtTabBarProps {
  active: MgmtTab
  onChange?: (tab: MgmtTab) => void
}

export default function MgmtTabBar({ active, onChange }: MgmtTabBarProps) {
  return (
    <div className="mt-4">
      <div className="sm:hidden">
        <Select
          value={active}
          onValueChange={v => {
            if (isMgmtTab(v)) onChange?.(v)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="tab" />
          </SelectTrigger>
          <SelectContent>
            {tabs.map(t => (
              <SelectItem key={t.id} value={t.id}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <nav
        className="hidden sm:flex mt-2 gap-2 overflow-x-auto snap-x snap-mandatory touch-pan-x py-1"
        aria-label="management tabs"
      >
        {tabs.map(t => {
          const Icon = t.icon
          const isActive = active === t.id
          const base = 'gap-2 lowercase flex items-center snap-start'
          const activeClasses = 'bg-primary-600 text-white hover:bg-primary-700 shadow-sm'
          const inactiveClasses = 'bg-transparent text-muted-foreground hover:bg-white/3'
          return (
            <Button
              key={t.id}
              variant={isActive ? 'default' : 'ghost'}
              size="sm"
              onClick={() => onChange?.(t.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`${base} ${isActive ? activeClasses : inactiveClasses} px-3 py-2 min-w-[6rem] sm:min-w-[7.5rem]`}
            >
              <Icon className={'w-4 h-4 ' + (isActive ? 'text-white' : 'text-muted-foreground')} />

              <span className="text-sm hidden md:inline">{t.label}</span>

              <span className="text-xs md:hidden inline">{t.label.split(' ')[0]}</span>
            </Button>
          )
        })}
      </nav>
    </div>
  )
}
