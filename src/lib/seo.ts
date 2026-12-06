export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'https://iraya3d.com';

export const SITE_NAME = 'IRAYA 3D';
export const SITE_TAGLINE = 'Free Open-World 3D City Driving & Multiplayer Sports Arenas';
export const SITE_DESCRIPTION =
  'Explore IRAYA 3D, a free browser & mobile 3D open-world city featuring Rapier 3D car physics, road carjacking, AI traffic & roaming citizens, auto-drive cruising, and playable 3D WWE Fighters, Connect 4, and Tic-Tac-Toe arenas—plus a built-in MCP server for AI agents.';
export const LAST_UPDATED_ISO = '2026-12-06';

export interface FaqEntry {
  question: string;
  answer: string;
}

export const IRAYA_FAQS: FaqEntry[] = [
  {
    question: 'What is IRAYA 3D?',
    answer:
      'IRAYA 3D is a free, instant-play 3D open-world web and mobile game built with Next.js 15, Three.js, and Rapier 3D physics. Players can walk, run, drive or hijack any car on curved city roads, explore gaming districts, and enter live 3D arenas including WWE Fighters, 3D Connect 4, and 3D Tic-Tac-Toe.',
  },
  {
    question: 'Do I need to download or install anything to play IRAYA 3D?',
    answer:
      'No download is required. IRAYA 3D runs directly in desktop, laptop, tablet, and mobile web browsers using WebGL and lazy-loaded 3D arena bundles, and can also be installed as a Progressive Web App (PWA).',
  },
  {
    question: 'How do I drive or hijack cars on the road in IRAYA 3D?',
    answer:
      'Spawn beside the 4 starter vehicles on the Scenic Highway or walk up to any live AI-driven car on city streets and press F (or tap Hijack/Drive on mobile). Your character pulls the city driver out of the driver-side door, hops into the seat, and drives that vehicle with its matching CarSpec physics.',
  },
  {
    question: 'How does Auto-Drive work and can I still steer manually?',
    answer:
      'While driving, press C (or tap Auto on mobile) to engage Pure Pursuit road-following Auto-Drive with traffic braking. You can steer manually with A/D or the virtual joystick, or brake with S at any time to change direction—Auto-Drive immediately adapts to the new road ahead.',
  },
  {
    question: 'What multiplayer and AI game modes are included in IRAYA 3D?',
    answer:
      '3D WWE Fighters supports Solo vs AI (Easy, Medium, Hard), 2-Player Local pass-and-play, and PeerJS online multiplayer via room invite links. 3D Tic-Tac-Toe and 3D Connect 4 both feature Solo vs AI (including Minimax tactical AI) and 2-Player Local modes.',
  },
  {
    question: 'Can AI agents connect to and play IRAYA 3D via MCP?',
    answer:
      'Yes. IRAYA 3D ships with a Model Context Protocol (MCP) stdio server (npm run mcp) and live /api/mcp-bridge endpoint exposing tools to inspect world telemetry, capture live 3D WebGL screenshots and ASCII radar maps, move/teleport, hijack or drive cars, and play mini-games.',
  },
];
