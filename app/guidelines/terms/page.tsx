import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export const metadata: Metadata = {
  title: 'terms of service',
  description: 'Terms of service for The Everything Assistant.',
}

export default function TermsOfServicePage() {
  return (
    <div
      className="bg-background text-foreground font-sans min-h-screen overflow-y-auto"
      data-allow-touch-scroll
    >
      <main id="main-content" className="max-w-2xl mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 text-[14px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            chat
          </Link>
          <h1 className="mt-2 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
            terms of service
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
            Effective June 25, 2025
          </p>
        </header>

        <div className="divide-y divide-border border-t border-border text-[15px] leading-[1.45] text-muted-foreground">
          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              1. Acceptance of Terms
            </h2>
            <p>
              By accessing or using this assistant (&quot;Service&quot;), you agree to be bound by
              these Terms of Service (&quot;Terms&quot;). If you do not agree, do not use the
              Service.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              2. Service Description
            </h2>
            <p>
              The Service answers questions and runs campus tools as requested by users, including
              data retrieval and integration with OpenAI models and external tools such as Parallel
              web search.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              3. User Requirements
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                You must be at least 18 years old or have consent from a legal guardian to use the
                Service.
              </li>
              <li>
                You agree not to misuse the Service or attempt unauthorized access to its systems.
              </li>
              <li>You will not submit harmful, illegal, or infringing content.</li>
            </ul>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              4. AI and Search Providers
            </h2>
            <p>
              The Service uses OpenAI to process AI model requests and may use Parallel for web
              search and page extraction. Their use of data is governed by their respective Terms
              of Service and Privacy Policies.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              5. No Affiliation
            </h2>
            <p>
              This Service is independent and is not affiliated with, endorsed by, or sponsored by
              any university, academic institution, government agency, or other organization unless
              explicitly stated. References to external systems are for informational purposes
              only.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              6. Rate Limiting
            </h2>
            <p>
              We enforce request rate limits to keep the service reliable. Excessive requests may
              result in temporary suspension.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              7. Disclaimer of Warranties
            </h2>
            <p>
              The Service is provided &quot;as is&quot; without warranties of any kind, express or
              implied, including fitness for a particular purpose.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              8. Limitation of Liability
            </h2>
            <p>
              Under no circumstances shall we be liable for indirect, incidental, or consequential
              damages arising from your use of the Service.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              9. Termination
            </h2>
            <p>
              We may suspend or terminate your access at any time for violations of these Terms or
              for maintenance reasons.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              10. Changes to Terms
            </h2>
            <p>
              We reserve the right to modify these Terms at any time. Continued use after changes
              constitutes acceptance.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              11. Governing Law and Contact
            </h2>
            <p>
              These Terms are governed by applicable local laws. For questions or rate limit
              inquiries, email{' '}
              <a
                href="mailto:support@vimegle.com"
                className="text-foreground underline underline-offset-2 hover:text-primary transition-colors duration-150"
              >
                support@vimegle.com
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
