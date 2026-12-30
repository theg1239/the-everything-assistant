'use client'

import '@/styles/globals.css'
import { geistSans } from './font'
import { Broken } from '@/components/broken'

export default function GlobalError() {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} font-sans`}>
        <Broken />
      </body>
    </html>
  )
}
