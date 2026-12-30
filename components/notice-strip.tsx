'use client'

import { useState } from 'react'
import { X } from '@/components/icons'
import { useFlags } from '@/contexts/flags-context'
import { NOTICE_COOKIE, noticeId } from '@/lib/notice'

export function NoticeStrip() {
  const { notice } = useFlags()
  const [closed, setClosed] = useState<string>()
  if (!notice || closed === notice) return null
  return (
    <div role="status" className="notice-strip">
      <p>{notice}</p>
      <button
        type="button"
        aria-label="close notice"
        onClick={() => {
          document.cookie = `${NOTICE_COOKIE}=${noticeId(notice)}; path=/; max-age=2592000; samesite=lax`
          setClosed(notice)
        }}
      >
        <X size={16} />
      </button>
    </div>
  )
}
