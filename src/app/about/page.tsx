import type { Metadata } from 'next';
import Link from 'next/link';
import { CAR_SPECS } from '@/games/world/physics/CarSpecs';
import { JsonLd } from '@/components/StructuredData';
import {
  IRAYA_FAQS,
  LAST_UPDATED_ISO,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Game Guide, Cars, Controls & FAQ',
  description:
    'Complete guide to IRAYA 3D: compare all 4 driveable cars, learn road carjacking and Pure Pursuit Auto-Drive controls, explore playable 3D WWE, Connect 4, and Tic-Tac-Toe arenas, and connect AI agents via MCP.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: 'IRAYA 3D — Complete Guide, Vehicle Specs & FAQ',
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/about`,
    type: 'article',
  },
};

export default function AboutPage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Play IRAYA 3D', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Guide & FAQ', item: `${SITE_URL}/about` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: IRAYA_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      },
      {
        '@type': 'HowTo',
        name: 'How to Hijack and Drive Any Road Car in IRAYA 3D',
        description:
          'Pull a city driver out of any moving traffic car and drive it across IRAYA 3D.',
        step: [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Approach a road vehicle',
            text: 'Walk or sprint (Shift on desktop, RUN toggle on mobile) near any AI traffic vehicle on city streets.',
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Trigger the hijack action',
            text: 'Press F on desktop or tap the Hijack Road Car button on mobile when the prompt appears.',
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Drive or enable Auto-Drive',
            text: 'Use W/A/S/D or mobile GAS/Brake/Joystick to drive, Space to drift, Shift for nitro, or press C for Auto-Drive.',
          },
        ],
      },
    ],
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-10 sm:px-8">
      <JsonLd data={faqSchema} />

      <article className="max-w-4xl mx-auto space-y-10">
        {/* Top Navigation */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">
              {SITE_NAME} • Official Guide &amp; Reference
            </p>
            <h1 className="text-3xl sm:text-4xl font-black text-white mt-1">
              IRAYA 3D: Open-World City Driving &amp; 3D Arenas
            </h1>
            <p className="text-xs text-slate-400 mt-2">
              Author: <span className="text-slate-200 font-semibold">IRAYA Studio</span> • Last updated:{' '}
              <time dateTime={LAST_UPDATED_ISO}>{LAST_UPDATED_ISO}</time>
            </p>
          </div>

          <Link
            href="/"
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs uppercase tracking-wider shadow-lg hover:brightness-110 transition-all"
          >
            Play IRAYA 3D Now →
          </Link>
        </header>

        {/* AEO TL;DR Answer Box */}
        <section className="p-5 rounded-3xl bg-slate-900/90 border border-cyan-500/30 space-y-2">
          <h2 className="text-sm font-black uppercase tracking-wider text-cyan-400">
            TL;DR — What is IRAYA 3D?
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            <strong>IRAYA 3D</strong> is a free, zero-install 3D browser and mobile open-world game powered by{' '}
            <strong>Next.js 15</strong>, <strong>Three.js WebGL</strong>, and <strong>Rapier 3D physics</strong>.
            Explore curved city parkways and districts, sprint on foot, hijack any AI-driven car on the road, cruise with
            Pure Pursuit Auto-Drive, and enter live 3D arenas for <strong>WWE Fighters</strong> (Solo AI, 2P Local, and
            Online PeerJS), <strong>3D Connect 4</strong>, and <strong>3D Tic-Tac-Toe</strong>.
          </p>
        </section>

        {/* GEO Structured Vehicle Comparison Table */}
        <section className="space-y-3">
          <h2 className="text-xl font-black text-white">Driveable Vehicles in IRAYA 3D</h2>
          <p className="text-sm text-slate-400">
            All 4 vehicle classes are available at the Scenic Overlook and appear in live city traffic with unique Rapier handling specs:
          </p>
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/70">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-white/5 text-cyan-300 uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Top Speed</th>
                  <th className="px-4 py-3">Nitro Boost</th>
                  <th className="px-4 py-3">Gears</th>
                  <th className="px-4 py-3">Mass</th>
                  <th className="px-4 py-3">Handling Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {CAR_SPECS.map((car) => (
                  <tr key={car.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-bold text-white">{car.name}</td>
                    <td className="px-4 py-3 font-mono text-emerald-300">
                      {car.maxSpeed} m/s ({Math.round(car.maxSpeed * 3.6)} km/h)
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-300">
                      {car.boostSpeed} m/s ({Math.round(car.boostSpeed * 3.6)} km/h)
                    </td>
                    <td className="px-4 py-3">{car.gears}</td>
                    <td className="px-4 py-3">{car.mass} kg</td>
                    <td className="px-4 py-3 text-slate-300">{car.tagline}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Playable Arenas & How-To Guide */}
        <section className="grid sm:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-slate-900/70 border border-white/10 space-y-3">
            <h2 className="text-lg font-black text-white">Playable 3D Arenas</h2>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <strong className="text-rose-400">🥊 3D WWE Fighters:</strong> Ring combat with jabs, crosses,
                roundhouse kicks, blocking, finisher slams, Solo vs AI, 2P Local, and PeerJS online rooms.
              </li>
              <li>
                <strong className="text-cyan-400">❌ 3D Tic-Tac-Toe:</strong> Floating 3D cyber grid with Easy, Medium,
                and unbeatable Minimax AI plus 2P Local.
              </li>
              <li>
                <strong className="text-amber-400">🔴 3D Connect 4:</strong> Gravity-dropping 7×6 rack with Casual,
                Tactical, and Master (3-ply alpha-beta minimax) AI.
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900/70 border border-white/10 space-y-3">
            <h2 className="text-lg font-black text-white">How to Hijack Road Cars &amp; Auto-Drive</h2>
            <ol className="list-decimal list-inside space-y-2 text-sm text-slate-300">
              <li>Walk or sprint (<code className="text-cyan-300">Shift</code> / mobile <code className="text-cyan-300">RUN</code>) beside any running traffic vehicle.</li>
              <li>Press <code className="text-amber-300">F</code> (or tap <strong>Hijack</strong>) to pull the city driver out and take the wheel.</li>
              <li>Press <code className="text-emerald-300">C</code> for Pure Pursuit Auto-Drive; steer anytime with <code className="text-emerald-300">A/D</code> or joystick.</li>
            </ol>
          </div>
        </section>

        {/* Visible FAQ Section matching FAQPage JSON-LD */}
        <section className="space-y-4">
          <h2 className="text-xl font-black text-white">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {IRAYA_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="p-4 rounded-2xl bg-slate-900/70 border border-white/10 space-y-1.5"
              >
                <h3 className="text-sm sm:text-base font-bold text-cyan-300">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* AI Crawler / MCP Footer */}
        <footer className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>
            AI Agent &amp; Crawler Docs:{' '}
            <a href="/llms.txt" className="text-cyan-400 hover:underline">
              /llms.txt
            </a>{' '}
            •{' '}
            <a href="/llms-full.txt" className="text-cyan-400 hover:underline">
              /llms-full.txt
            </a>{' '}
            •{' '}
            <a href="/sitemap.xml" className="text-cyan-400 hover:underline">
              /sitemap.xml
            </a>
          </span>
          <Link href="/" className="text-cyan-400 font-bold hover:underline">
            Return to 3D City
          </Link>
        </footer>
      </article>
    </div>
  );
}
