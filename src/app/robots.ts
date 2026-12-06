import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/llms.txt', '/llms-full.txt'],
        disallow: ['/api/mcp-bridge', '/api/scores'],
      },
      // Explicitly welcome Generative AI / Answer Engine crawlers (GEO & AEO)
      {
        userAgent: [
          'GPTBot',
          'ChatGPT-User',
          'OAI-SearchBot',
          'ClaudeBot',
          'Claude-Web',
          'PerplexityBot',
          'Googlebot',
          'Google-Extended',
          'Applebot-Extended',
          'Bingbot',
        ],
        allow: ['/', '/about', '/llms.txt', '/llms-full.txt'],
        disallow: ['/api/mcp-bridge', '/api/scores'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
