import { Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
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
import { PerformanceMonitor } from '@/components/performance-monitor'
import { cookies, headers } from 'next/headers'
import { authAllowingPendingMfa } from '@/lib/auth'
import {
  GlobalBroadcastDialog,
  PWAInstallDialog,
  SpotifyBubble,
} from '@/app/_components/deferred-widgets'
import { SidebarWrapper } from '@/components/sidebar-wrapper'
import { NewChatHotkey } from '@/components/new-chat-hotkey'
import { ChatHistoryDialog } from '@/components/chat-history-dialog'
import { getLatestBroadcast } from '@/lib/broadcast'

const geistSans = Geist({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || 'https://www.everything-assistant.com'),
  title: {
    default: 'the everything assistant',
    template: '%s | the everything assistant',
  },
  description:
    'Campus assistant for VTOP, past papers, mess menus, timetables, attendance, and grades.',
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
  openGraph: {
    title: 'the everything assistant',
    description:
      'Campus assistant for VTOP, past papers, mess menus, timetables, attendance, and grades.',
    url: 'https://www.everything-assistant.com',
    siteName: 'the everything assistant',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'the everything assistant',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'the everything assistant',
    description:
      'Campus assistant for VTOP, past papers, mess menus, timetables, attendance, and grades.',
    images: ['/og-image.jpg'],
    creator: '@everythingasst',
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com',
  },
  other: {
    'google-site-verification': process.env.GOOGLE_SITE_VERIFICATION || '',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover' as const,
  interactiveWidget: 'resizes-content' as const,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f3f8' },
    { media: '(prefers-color-scheme: dark)', color: '#080d19' },
  ],
}

/** A page from before a release can ask for a script that is gone. Load the new page, once. */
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
    // Someone who joins later has no use for old news.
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
  // Seed the client session even while an MFA challenge is pending (auth() returns null
  // then), so the MFA gate can render the challenge instead of bouncing to /login.
  const [session, cookieStore, requestHeaders] = await Promise.all([
    authAllowingPendingMfa(),
    cookies(),
    headers(),
  ])
  const nonce = requestHeaders.get('x-nonce') ?? undefined
  const isFullySignedIn = Boolean(session && (!session.mfa.required || session.mfa.verified))
  const sidebarCookie = cookieStore.get(SIDEBAR_OPEN_COOKIE)?.value
  const initialSidebarOpen = sidebarCookie === undefined ? undefined : sidebarCookie === 'true'
  // An open sidebar arrives filled in. A closed one fetches its list when the browser is idle.
  const initialChats =
    initialSidebarOpen && isFullySignedIn && session?.user?.id
      ? await listChats(session.user.id, { limit: CHATS_PAGE_SIZE }).catch(() => undefined)
      : undefined

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: reloadWhenStale }} />
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'WebSite',
                  '@id': 'https://www.everything-assistant.com/#website',
                  url: 'https://www.everything-assistant.com',
                  name: 'the everything assistant',
                  description:
                    'Campus assistant for VTOP, past papers, mess menus, timetables, attendance, and grades.',
                  publisher: {
                    '@id': 'https://www.everything-assistant.com/#organization',
                  },
                  potentialAction: [
                    {
                      '@type': 'SearchAction',
                      target: {
                        '@type': 'EntryPoint',
                        urlTemplate: 'https://www.everything-assistant.com/?q={search_term_string}',
                      },
                      'query-input': 'required name=search_term_string',
                    },
                  ],
                  inLanguage: 'en-US',
                },
                {
                  '@type': 'Organization',
                  '@id': 'https://www.everything-assistant.com/#organization',
                  name: 'The Everything Assistant',
                  url: 'https://www.everything-assistant.com',
                  logo: {
                    '@type': 'ImageObject',
                    '@id': 'https://www.everything-assistant.com/#logo',
                    inLanguage: 'en-US',
                    url: 'https://www.everything-assistant.com/icons/icon-512.png',
                    contentUrl: 'https://www.everything-assistant.com/icons/icon-512.png',
                    width: 512,
                    height: 512,
                    caption: 'The Everything Assistant',
                  },
                  image: {
                    '@id': 'https://www.everything-assistant.com/#logo',
                  },
                  sameAs: [],
                },
                {
                  '@type': 'WebApplication',
                  '@id': 'https://www.everything-assistant.com/#webapp',
                  name: 'The Everything Assistant',
                  description:
                    'Campus assistant for VTOP, past papers, mess menus, timetables, attendance, and grades.',
                  url: 'https://www.everything-assistant.com',
                  applicationCategory: 'EducationalApplication',
                  operatingSystem: 'Any',
                  browserRequirements: 'Requires JavaScript. Requires HTML5.',
                  offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'USD',
                  },
                  featureList: [
                    'VTOP Integration',
                    'Past Papers Search',
                    'Mess Menu',
                    'Attendance Tracker',
                    'Timetable',
                    'Grades and CGPA',
                    'Exam Schedule',
                    'Academic Calendar',
                  ],
                },
                {
                  '@type': 'FAQPage',
                  '@id': 'https://www.everything-assistant.com/#faq',
                  mainEntity: [
                    {
                      '@type': 'Question',
                      name: 'What is The Everything Assistant?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'The Everything Assistant is a campus assistant for checking VTOP attendance, marks, timetables, grades, mess menus, and past papers.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'How are my VTOP credentials stored?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Your VTOP password is encrypted on our server, never stored in plaintext, and you can unlink any time in settings.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'Can I search past papers?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Yes. Search by course code or title to find FAT, CAT 1, CAT 2, and quiz papers.',
                      },
                    },
                  ],
                },
              ],
            }),
          }}
        />
        <meta name="application-name" content="The Everything Assistant" />
        <meta name="apple-mobile-web-app-title" content="Everything Assistant" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="msapplication-TileColor" content="#070a13" />
        <meta name="msapplication-tap-highlight" content="no" />
        <link rel="canonical" href="https://www.everything-assistant.com" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"
        />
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
            {/* Clean neutral surface (Scira-inspired); animated backgrounds opt-in via settings. */}
            <div aria-hidden className="fixed inset-0 w-full h-full z-[-10] bg-background" />
            <NewChatHotkey />
            <ChatHistoryDialog />
            <MobileViewportFix />
            <ScrollToTop />
            {process.env.NODE_ENV === 'development' && <PerformanceMonitor />}
            <QueryProvider>
              <SidebarProvider initialOpen={initialSidebarOpen} initialChats={initialChats}>
                <MFAGate>
                  <PdfDockProvider>
                    <SidebarWrapper />
                    {children}
                    <PdfDock />
                    <SpotifyBubble />
                  </PdfDockProvider>
                </MFAGate>
              </SidebarProvider>
            </QueryProvider>
            <Toaster
              position="top-right"
              closeButton
              richColors
              theme="dark"
              toastOptions={{
                style: {
                  background: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  color: 'hsl(var(--card-foreground))',
                  borderRadius: '0.75rem',
                  padding: '12px 16px',
                  fontSize: '14px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                  backdropFilter: 'blur(8px)',
                  maxWidth: '400px',
                },
                className: 'sonner-toast',
              }}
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
