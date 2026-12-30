import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export const metadata: Metadata = {
  title: 'privacy policy',
  description: 'Privacy policy for The Everything Assistant.',
}

export default function PrivacyPolicyPage() {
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
            privacy policy
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
            Effective June 25, 2025
          </p>
        </header>

        <div className="divide-y divide-border border-t border-border text-[15px] leading-[1.45] text-muted-foreground">
          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              1. Introduction
            </h2>
            <p>
              This Privacy Policy (&quot;Policy&quot;) explains how we collect, use, and protect
              your information when you use this assistant (&quot;we&quot;, &quot;us&quot;). By
              accessing or using the assistant, you agree to this Policy.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              2. Definitions
            </h2>
            <dl className="space-y-2">
              <div>
                <dt className="font-medium text-foreground">Personal Data</dt>
                <dd>Information relating to an identified or identifiable person.</dd>
              </div>
              <div>
                <dt className="font-medium text-foreground">Processing</dt>
                <dd>Any operation performed on Personal Data.</dd>
              </div>
            </dl>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              3. Data Collection
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Session data and anonymous analytics to operate and maintain the service.</li>
              <li>
                Your VTOP password is encrypted on our server (AES-256-GCM), never stored in
                plaintext, used only to fetch your VTOP data on request, and deleted when you
                unlink any time or delete your account.
              </li>
            </ul>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              4. Use of Information
            </h2>
            <p>We use collected data solely to operate, maintain, and improve the assistant.</p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              5. AI and Search Providers
            </h2>
            <p>
              AI model requests are processed through OpenAI. When web search or page extraction is
              used, relevant queries or URLs may also be sent to Parallel. Their handling of data
              is governed by their respective Terms of Service and Privacy Policies.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              6. Data Sharing
            </h2>
            <p>
              We do not sell or rent Personal Data. We may share information to comply with legal
              obligations or protect our rights.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              7. Data Security
            </h2>
            <p>
              We implement standard security measures to protect your data against unauthorized
              access or disclosure.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              8. Retention
            </h2>
            <p>
              Data is retained only as long as necessary to provide the service or meet legal
              duties.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              9. Your Rights
            </h2>
            <p>
              You may request access, correction, or deletion of your Personal Data by contacting
              us at the address below.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              10. Updates
            </h2>
            <p>
              We may update this Policy to reflect changes in practices or legal requirements. We
              will notify users of significant changes.
            </p>
          </section>

          <section className="py-6 space-y-2">
            <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
              11. Contact
            </h2>
            <p>
              For questions or privacy requests, email{' '}
              <a
                href="mailto:privacy@vimegle.com"
                className="text-foreground underline underline-offset-2 hover:text-primary transition-colors duration-150"
              >
                privacy@vimegle.com
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
