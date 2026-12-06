import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'IRAYA 3D — Open-World City Driving & Multiplayer 3D Sports Arenas';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #050914 0%, #0f172a 55%, #082f49 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '18px',
              height: '18px',
              borderRadius: '999px',
              background: '#22d3ee',
            }}
          />
          <span
            style={{
              fontSize: '26px',
              fontWeight: 800,
              letterSpacing: '0.2em',
              color: '#38bdf8',
            }}
          >
            IRAYA 3D OPEN WORLD
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              fontSize: '74px',
              fontWeight: 900,
              lineHeight: 1.05,
              letterSpacing: '-0.02em',
            }}
          >
            Drive. Roam. Clash in 3D.
          </div>
          <div style={{ fontSize: '30px', color: '#cbd5e1', maxWidth: '940px' }}>
            Free browser &amp; mobile 3D city with Rapier vehicle physics, road carjacking, curved parkways, WWE 3D combat, Connect 4, and Tic-Tac-Toe.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px' }}>
          {['4 Distinct Cars + Hijacking', '3D WWE Fighters (Online + AI)', 'Connect 4 & Tic-Tac-Toe 3D', 'MCP AI Agent Bridge'].map(
            (badge) => (
              <div
                key={badge}
                style={{
                  padding: '12px 22px',
                  borderRadius: '16px',
                  background: 'rgba(34, 211, 238, 0.14)',
                  border: '1px solid rgba(34, 211, 238, 0.45)',
                  fontSize: '20px',
                  fontWeight: 700,
                  color: '#67e8f9',
                }}
              >
                {badge}
              </div>
            )
          )}
        </div>
      </div>
    ),
    { ...size }
  );
}
