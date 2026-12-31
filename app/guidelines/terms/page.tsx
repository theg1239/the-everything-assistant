import { linkPreview } from '@/lib/link-preview'
import { PublicShell, publicTitle } from '@/components/public-shell'

export const metadata = linkPreview('home', {
  title: 'terms of service',
  description:
    'terms of service for using the everything assistant, covering account requirements, AI providers, rate limits and support.',
  path: '/guidelines/terms',
})

export default function TermsOfServicePage() {
  return (
    <PublicShell>
      <div className="mb-8">
        <h1 className={publicTitle}>terms of service</h1>
        <p className="mt-5 text-muted-foreground tabular-nums">Effective December 30, 2026</p>
      </div>

      <div className="mt-14 grid gap-10 text-[1.0625rem] leading-[1.7] text-muted-foreground">
        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">1. Acceptance of Terms</h2>
          <p>
            By accessing or using this assistant (&quot;Service&quot;), you agree to be bound by
            these Terms of Service (&quot;Terms&quot;). If you do not agree, do not use the Service.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">2. Service Description</h2>
          <p>
            The Service answers questions and runs campus tools as requested by users, including
            data retrieval and integration with OpenAI and Anthropic models and external tools such
            as Parallel web search.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">3. User Requirements</h2>
          <ul className="list-disc space-y-2 pl-5">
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

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">4. AI and Search Providers</h2>
          <p>
            The Service uses OpenAI and Anthropic to process AI model requests and may use Parallel
            for web search and page extraction. Their use of data is governed by their respective
            Terms of Service and Privacy Policies.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">5. No Affiliation</h2>
          <p>
            This Service is independent and is not affiliated with, endorsed by, or sponsored by any
            university, academic institution, government agency, or other organization unless
            explicitly stated. References to external systems are for informational purposes only.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">6. Rate Limiting</h2>
          <p>
            We enforce request rate limits to keep the service reliable. Excessive requests may
            result in temporary suspension.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">7. Disclaimer of Warranties</h2>
          <p>
            The Service is provided &quot;as is&quot; without warranties of any kind, express or
            implied, including fitness for a particular purpose.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">8. Limitation of Liability</h2>
          <p>
            Under no circumstances shall we be liable for indirect, incidental, or consequential
            damages arising from your use of the Service.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">9. Termination</h2>
          <p>
            We may suspend or terminate your access at any time for violations of these Terms or for
            maintenance reasons.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">10. Changes to Terms</h2>
          <p>
            We reserve the right to modify these Terms at any time. Continued use after changes
            constitutes acceptance.
          </p>
        </section>

        <section className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&>*]:max-w-[42rem] [&>*:not(h2)]:lg:col-start-2">
          <h2 className="text-xl leading-snug text-foreground">11. Governing Law and Contact</h2>
          <p>
            These Terms are governed by applicable local laws. For questions or rate limit
            inquiries, email{' '}
            <a
              href="mailto:support@vimegle.com"
              className="text-primary underline underline-offset-2 transition-colors duration-150 hover:text-foreground"
            >
              support@vimegle.com
            </a>
            .
          </p>
        </section>
      </div>
    </PublicShell>
  )
}
