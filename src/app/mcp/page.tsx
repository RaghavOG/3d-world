import type { Metadata } from 'next';
import { McpConsoleClient } from '@/components/McpConsoleClient';
import { JsonLd } from '@/components/StructuredData';
import { SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'MCP AI Agent Command Center',
  description:
    'Single-screen MCP control room for IRAYA 3D: inspect live WebGL screenshots, 160m tactical radar, autonomous goals (drive_to_station, hijack_nearest_car, play_full_turn, combo_attack), AI Rival racers & spectator cam, and stdio MCP setup.',
  alternates: {
    canonical: '/mcp',
  },
  openGraph: {
    title: 'IRAYA 3D — MCP Command Center & AI Agent Hub',
    description:
      'Control, visualize, and race inside IRAYA 3D with the Model Context Protocol (MCP).',
    url: `${SITE_URL}/mcp`,
    type: 'website',
  },
};

export default function McpDashboardPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Play IRAYA 3D', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'MCP Command Center', item: `${SITE_URL}/mcp` },
    ],
  };

  return (
    <>
      <JsonLd data={schema} />
      <McpConsoleClient />
    </>
  );
}
