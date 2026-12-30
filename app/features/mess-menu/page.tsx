import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

export const metadata: Metadata = {
  title: 'mess menu',
  description: 'Check daily breakfast, lunch, snacks, and dinner menus by hostel and mess type.',
  openGraph: {
    title: 'mess menu | the everything assistant',
    description: 'Check daily breakfast, lunch, snacks, and dinner menus by hostel and mess type.',
    url: 'https://www.everything-assistant.com/features/mess-menu',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/mess-menu',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Mess Menu',
  applicationCategory: 'LifestyleApplication',
  operatingSystem: 'Web',
  description: 'Check daily breakfast, lunch, snacks, and dinner menus by hostel and mess type.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
}

export default function MessMenuPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturePageTemplate
        title="mess menu"
        queries={[
          'what is for lunch today',
          'what is the dinner menu',
          'mess menu for tomorrow',
          'breakfast options',
          'what is for snacks',
        ]}
        breadcrumb={[{ label: 'features', href: '/features' }]}
      />
    </>
  )
}
