import React from 'react';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/seo';

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export function RootGameStructuredData() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: 'en',
      },
      {
        '@type': ['WebApplication', 'VideoGame'],
        '@id': `${SITE_URL}/#game`,
        name: SITE_NAME,
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web Browser, Windows, macOS, Android, iOS',
        genre: ['Open World', 'Racing', 'Fighting', 'Board Game', 'Arcade'],
        gamePlatform: ['Web Browser', 'Progressive Web App'],
        playMode: ['SinglePlayer', 'MultiPlayer'],
        numberOfPlayers: {
          '@type': 'QuantitativeValue',
          minValue: 1,
          maxValue: 2,
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        author: {
          '@type': 'Organization',
          name: 'IRAYA Studio',
          url: SITE_URL,
        },
      },
    ],
  };

  return <JsonLd data={schema} />;
}
