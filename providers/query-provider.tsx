'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useSession } from 'next-auth/react'
import { useState } from 'react'

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const { data } = useSession()
  return <SessionQueries key={data?.user?.id ?? 'signed-out'}>{children}</SessionQueries>
}

function SessionQueries({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}
