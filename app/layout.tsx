import { Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { geistSans } from './font'
import '@/styles/globals.css'
import { ThemeProvider } from '@/providers/theme-provider'
import { SessionProvider } from '@/providers/session-provider'
import { SidebarProvider } from '@/contexts/sidebar-context'
import { CHATS_PAGE_SIZE, SIDEBAR_OPEN_COOKIE } from '@/contexts/sidebar-cookie'
import { listChats } from '@/lib/chat-summaries'
import QueryProvider from '@/providers/query-provider'
import { MFAGate } from '@/components/mfa-gate'
import { Toaster } from 'sonner'
import MobileViewportFix from '@/components/mobile-viewport-fix'
import ScrollToTop from '@/components/scroll-to-top'
import { PdfDockProvider } from '@/contexts/pdf-dock-context'
import PdfDock from '@/components/pdf-dock'
import { FlagsProvider } from '@/contexts/flags-context'
import { NOTICE_COOKIE, noticeId } from '@/lib/notice'
import { flagsFor, shownSettings } from '@/lib/settings'
import { PerformanceMonitor } from '@/components/performance-monitor'
import { cookies, headers } from 'next/headers'
import { authAllowingPendingMfa } from '@/lib/auth'
import {
  GlobalBroadcastDialog,
  PWAInstallDialog,
  MusicDock,
} from '@/app/_components/deferred-widgets'
import { SidebarWrapper } from '@/components/sidebar-wrapper'
import { NewChatHotkey } from '@/components/new-chat-hotkey'
import { ChatHistoryDialog } from '@/components/chat-history-dialog'
import { getLatestBroadcast } from '@/lib/broadcast'
import { linkPreview } from '@/lib/link-preview'

const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim()
const bingVerification = process.env.BING_SITE_VERIFICATION?.trim()

export const metadata: Metadata = {
  ...linkPreview('home', {
    title: 'the everything assistant',
    description:
      'free AI assistant for VIT Vellore students. ask about VTOP attendance, marks, grades, timetable, mess menus and past papers.',
  }),
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || 'https://www.everything-assistant.com'),
  title: {
    default: 'the everything assistant',
    template: '%s | the everything assistant',
  },
  manifest: '/manifest.webmanifest',
  authors: [{ name: 'The Everything Assistant', url: 'https://www.everything-assistant.com' }],
  creator: 'The Everything Assistant',
  publisher: 'The Everything Assistant',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  category: 'Education',
  classification: 'Educational Assistant',
  icons: {
    icon: [
      { url: '/icons/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/icons/icon-32.png',
    apple: { url: '/icons/apple-icon-180.png', sizes: '180x180', type: 'image/png' },
  },
  ...(googleVerification || bingVerification
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification ? { other: { 'msvalidate.01': bingVerification } } : {}),
        },
      }
    : {}),
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover' as const,
  interactiveWidget: 'resizes-content' as const,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#dfdde7' },
    { media: '(prefers-color-scheme: dark)', color: '#080d19' },
  ],
}

const reloadWhenStale = `(() => {
  const fresh = () => {
    try {
      if (!navigator.onLine || Date.now() - (sessionStorage.reloadedAt || 0) < 60000) return
      sessionStorage.reloadedAt = Date.now()
      location.reload()
    } catch {}
  }
  addEventListener('vite:preloadError', fresh)
  addEventListener('error', e => e.target.tagName === 'SCRIPT' && e.target.src.includes('/_next/static/') && fresh(), true)
})()`

async function LatestBroadcast() {
  try {
    const latest = await getLatestBroadcast()
    const recent = latest && Date.now() - Date.parse(latest.createdAt) < 14 * 86_400_000
    return recent && <GlobalBroadcastDialog latestBroadcast={latest} />
  } catch (error) {
    console.error('failed to load latest broadcast', error)
    return null
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  const [session, cookieStore, requestHeaders, settings] = await Promise.all([
    authAllowingPendingMfa(),
    cookies(),
    headers(),
    shownSettings(),
  ])
  const nonce = requestHeaders.get('x-nonce') ?? undefined
  const isFullySignedIn = Boolean(session && (!session.mfa.required || session.mfa.verified))
  const flags = flagsFor(settings, isFullySignedIn ? session?.user?.email : null)
  if (flags.notice && cookieStore.get(NOTICE_COOKIE)?.value === noticeId(flags.notice))
    flags.notice = null
  const sidebarCookie = cookieStore.get(SIDEBAR_OPEN_COOKIE)?.value
  const initialSidebarOpen = sidebarCookie === undefined ? undefined : sidebarCookie === 'true'
  const initialChats =
    initialSidebarOpen && isFullySignedIn && session?.user?.id
      ? await listChats(session.user.id, { limit: CHATS_PAGE_SIZE }).catch(() => undefined)
      : undefined

  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: reloadWhenStale }} />
        <meta name="application-name" content="The Everything Assistant" />
        <meta name="apple-mobile-web-app-title" content="Everything Assistant" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="msapplication-TileColor" content="#070a13" />
        <meta name="msapplication-tap-highlight" content="no" />
        <style>{`
          :root {
            --vh: 1vh;
          }
          #__next {
            height: 100vh;
            height: calc(var(--vh, 1vh) * 100);
            overflow: auto;
            -webkit-overflow-scrolling: touch;
          }
        `}</style>
      </head>
      <body className={`${geistSans.variable} font-sans bg-background text-foreground`}>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <SessionProvider session={session}>
          <ThemeProvider
            nonce={nonce}
            attribute="class"
            defaultTheme="dark"
            enableSystem
            disableTransitionOnChange
          >
            <div aria-hidden className="fixed inset-0 w-full h-full z-[-10] bg-background" />
            <MobileViewportFix />
            <ScrollToTop />
            {process.env.NODE_ENV === 'development' && <PerformanceMonitor />}
            <QueryProvider>
              <NewChatHotkey />
              <ChatHistoryDialog />
              <FlagsProvider value={flags}>
                <SidebarProvider initialOpen={initialSidebarOpen} initialChats={initialChats}>
                  <MFAGate>
                    <PdfDockProvider>
                      <SidebarWrapper />
                      {children}
                      <PdfDock />
                      <MusicDock />
                    </PdfDockProvider>
                  </MFAGate>
                </SidebarProvider>
              </FlagsProvider>
            </QueryProvider>
            <Toaster
              position="top-right"
              mobileOffset={{ top: 64 }}
              toastOptions={{ unstyled: true, className: 'toast' }}
            />
            {isFullySignedIn && (
              <Suspense fallback={null}>
                <LatestBroadcast />
              </Suspense>
            )}
            <PWAInstallDialog />
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  )
}
