import type { Metadata } from 'next'
import { PublicShell } from '@/components/public-shell'

export const metadata: Metadata = {
  title: 'privacy policy',
  description: 'Privacy policy for The Everything Assistant.',
}

export default function PrivacyPolicyPage() {
  return (
    <PublicShell>
      <div className="mb-8">
        <h1 className="text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
          privacy policy
        </h1>
        <p className="mt-2 text-[0.8125rem] text-muted-foreground tabular-nums">
          Effective December 30, 2026
        </p>
      </div>

      <div className="divide-y divide-border border-t border-border text-[1rem] leading-[1.6] text-muted-foreground">
        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            1. Introduction
          </h2>
          <p>
            This Privacy Policy (&quot;Policy&quot;) explains how we collect, use, and protect your
            information when you use this assistant (&quot;we&quot;, &quot;us&quot;). By accessing
            or using the assistant, you agree to this Policy.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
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

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            3. Data Collection
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Session data and anonymous analytics to operate and maintain the service.</li>
            <li>
              Your chats, memories and uploads are stored with your account. You can delete chats
              and memories at any time. Deleting your account deletes all three.
            </li>
            <li>Files fetched from VTOP are deleted after about 30 days.</li>
            <li>
              Your VTOP password is encrypted on our server (AES-256-GCM), never stored in
              plaintext, used only to fetch your VTOP data and send requests you approve, and
              deleted when you unlink or delete your account.
            </li>
            <li>
              If you turn on overnight writing, an agent signs in to VTOP for you each night. It
              reads your chats, memories and VTOP records to write your page and any email you asked
              for. You can turn it off in settings.
            </li>
          </ul>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            4. Use of Information
          </h2>
          <p>We use collected data solely to operate, maintain, and improve the assistant.</p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            5. AI and Search Providers
          </h2>
          <p>
            AI model requests are processed through OpenAI. When web search or page extraction is
            used, relevant queries or URLs may also be sent to Parallel. Their handling of data is
            governed by their respective Terms of Service and Privacy Policies.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            6. Data Sharing
          </h2>
          <p>
            We do not sell or rent Personal Data. We may share information to comply with legal
            obligations or protect our rights.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            7. Data Security
          </h2>
          <p>
            We implement standard security measures to protect your data against unauthorized access
            or disclosure.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            8. Retention
          </h2>
          <p>
            Data is retained only as long as necessary to provide the service or meet legal duties.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            9. Your Rights
          </h2>
          <p>
            You may request access, correction, or deletion of your Personal Data by contacting us
            at the address below.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            10. Updates
          </h2>
          <p>
            We may update this Policy to reflect changes in practices or legal requirements. We will
            notify users of significant changes.
          </p>
        </section>

        <section className="space-y-2 py-6">
          <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
            11. Contact
          </h2>
          <p>
            For questions or privacy requests, email{' '}
            <a
              href="mailto:privacy@vimegle.com"
              className="text-primary underline underline-offset-2 transition-colors duration-150 hover:text-foreground"
            >
              privacy@vimegle.com
            </a>
            .
          </p>
        </section>
      </div>
    </PublicShell>
  )
}
