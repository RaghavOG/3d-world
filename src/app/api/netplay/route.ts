import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

interface RelayEnvelope {
  seq: number;
  from: 'host' | 'guest';
  msg: Record<string, unknown>;
  at: number;
}

interface RelayRoom {
  code: string;
  createdAt: number;
  hostSeenAt: number;
  guestSeenAt: number;
  nextSeq: number;
  messages: RelayEnvelope[];
}

const ROOM_TTL_MS = 10 * 60 * 1000;
const MAX_MESSAGES_PER_ROOM = 160;
const RELAY_USERNAME = '__iraya_netplay_relay__';

const g = globalThis as unknown as {
  __irayaNetRooms?: Map<string, RelayRoom>;
  __irayaRelayUserId?: string;
};
if (!g.__irayaNetRooms) {
  g.__irayaNetRooms = new Map<string, RelayRoom>();
}

function hasRemoteDb(): boolean {
  return Boolean(
    process.env.DATABASE_URL &&
      !process.env.DATABASE_URL.includes('localhost:5432') &&
      !process.env.DATABASE_URL.includes('127.0.0.1:5432')
  );
}

async function getRelayUserId(): Promise<string | null> {
  if (!hasRemoteDb()) return null;
  if (g.__irayaRelayUserId) return g.__irayaRelayUserId;
  try {
    const user = await prisma.user.upsert({
      where: { username: RELAY_USERNAME },
      update: {},
      create: { username: RELAY_USERNAME },
      select: { id: true },
    });
    g.__irayaRelayUserId = user.id;
    return user.id;
  } catch {
    return null;
  }
}

function pruneExpiredRooms(rooms: Map<string, RelayRoom>, now: number) {
  for (const [code, room] of rooms.entries()) {
    const lastActive = Math.max(room.createdAt, room.hostSeenAt, room.guestSeenAt);
    if (now - lastActive > ROOM_TTL_MS) {
      rooms.delete(code);
    }
  }
}

function getOrCreateRoom(rooms: Map<string, RelayRoom>, code: string, now: number): RelayRoom {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      createdAt: now,
      hostSeenAt: 0,
      guestSeenAt: 0,
      nextSeq: 1,
      messages: [],
    };
    rooms.set(code, room);
  }
  return room;
}

async function handleIceConfig() {
  const servers: Array<Record<string, unknown>> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ];

  // Optional custom TURN credentials configured in Vercel Environment Variables
  if (process.env.TURN_URL) {
    servers.push({
      urls: process.env.TURN_URL,
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }

  // Optional Metered TURN dynamic REST credential lookup (works cleanly on global.relay.metered.ca)
  const meteredKey = process.env.METERED_TURN_API_KEY;
  const meteredDomain = process.env.METERED_TURN_DOMAIN;
  if (meteredKey && meteredDomain) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { cache: 'no-store', signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const list = (await res.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(list)) {
          for (const item of list) servers.push(item);
        }
      }
    } catch {
      /* ignore metered fetch timeout */
    }
  }

  return NextResponse.json({ iceServers: servers });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get('action') === 'ice') {
    return handleIceConfig();
  }

  const code = (searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const role = searchParams.get('role') === 'guest' ? 'guest' : 'host';
  const since = Number(searchParams.get('since') || '0') || 0;

  if (code.length < 4) {
    return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
  }

  // Cross-lambda PostgreSQL room lookup when DATABASE_URL is provisioned (Vercel Serverless)
  const userId = await getRelayUserId();
  if (userId) {
    try {
      const rows = await prisma.gameSession.findMany({
        where: { gameId: `netplay:${code}`, isComplete: false },
        orderBy: { updatedAt: 'asc' },
        take: 160,
      });
      if (rows.length > 0) {
        const otherRole = role === 'host' ? 'guest' : 'host';
        let maxSeq = since;
        const messages: RelayEnvelope[] = [];
        for (const r of rows) {
          const st = (r.gameState || {}) as { seq?: number; from?: string; msg?: Record<string, unknown>; at?: number };
          const seq = Number(st.seq || 0);
          if (seq > maxSeq) maxSeq = seq;
          if (st.from === otherRole && seq > since && st.msg) {
            messages.push({ seq, from: otherRole, msg: st.msg, at: Number(st.at || Date.now()) });
          }
        }
        return NextResponse.json({
          exists: true,
          hostAlive: true,
          guestAlive: true,
          messages,
          nextSeq: maxSeq,
        });
      }
    } catch {
      /* fall through to in-memory room store */
    }
  }

  const rooms = g.__irayaNetRooms!;
  const now = Date.now();
  pruneExpiredRooms(rooms, now);

  const room = rooms.get(code);
  if (!room) {
    return NextResponse.json({ exists: false, hostAlive: false, guestAlive: false, messages: [], nextSeq: since });
  }

  if (role === 'host') room.hostSeenAt = now;
  else room.guestSeenAt = now;

  const otherRole = role === 'host' ? 'guest' : 'host';
  const messages = room.messages.filter((m) => m.seq > since && m.from === otherRole);
  const latestSeq = room.messages.length > 0 ? room.messages[room.messages.length - 1].seq : since;

  return NextResponse.json({
    exists: true,
    hostAlive: now - room.hostSeenAt < 15_000,
    guestAlive: now - room.guestSeenAt < 15_000,
    messages,
    nextSeq: latestSeq,
  });
}

export async function POST(req: Request) {
  const rooms = g.__irayaNetRooms!;
  const now = Date.now();
  pruneExpiredRooms(rooms, now);

  try {
    const body = (await req.json()) as {
      room?: string;
      role?: 'host' | 'guest';
      action?: 'create' | 'send' | 'close';
      messages?: Record<string, unknown>[];
    };

    const code = String(body.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    const role = body.role === 'guest' ? 'guest' : 'host';
    if (code.length < 4) {
      return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
    }

    const userId = await getRelayUserId();

    if (body.action === 'close') {
      rooms.delete(code);
      if (userId) {
        try {
          await prisma.gameSession.deleteMany({ where: { gameId: `netplay:${code}` } });
        } catch {
          /* ignore */
        }
      }
      return NextResponse.json({ ok: true });
    }

    // Mirror create & messages to Postgres when available so separate Vercel lambdas share the room
    if (userId) {
      try {
        if (body.action === 'create') {
          await prisma.gameSession.deleteMany({ where: { gameId: `netplay:${code}` } });
          await prisma.gameSession.create({
            data: {
              userId,
              gameId: `netplay:${code}`,
              gameState: { seq: 0, from: 'system', msg: { __sys: 'created' }, at: now },
            },
          });
        } else if (Array.isArray(body.messages)) {
          let base = Date.now() * 100;
          for (const msg of body.messages) {
            if (!msg || typeof msg !== 'object') continue;
            await prisma.gameSession.create({
              data: {
                userId,
                gameId: `netplay:${code}`,
                gameState: { seq: base++, from: role, msg: msg as object, at: now },
              },
            });
          }
        }
      } catch {
        /* fall through to memory store */
      }
    }

    const room =
      body.action === 'create' || role === 'host' || !!userId
        ? getOrCreateRoom(rooms, code, now)
        : rooms.get(code);

    if (!room) {
      return NextResponse.json({ ok: false, exists: false, error: 'Room not found on relay' }, { status: 404 });
    }

    if (role === 'host') room.hostSeenAt = now;
    else room.guestSeenAt = now;

    if (Array.isArray(body.messages)) {
      for (const msg of body.messages) {
        if (!msg || typeof msg !== 'object') continue;
        room.messages.push({
          seq: room.nextSeq++,
          from: role,
          msg,
          at: now,
        });
      }
      if (room.messages.length > MAX_MESSAGES_PER_ROOM) {
        room.messages.splice(0, room.messages.length - MAX_MESSAGES_PER_ROOM);
      }
    }

    const latestSeq = room.messages.length > 0 ? room.messages[room.messages.length - 1].seq : 0;
    return NextResponse.json({ ok: true, exists: true, nextSeq: latestSeq });
  } catch (err) {
    return NextResponse.json({ error: 'Invalid relay payload', details: String(err) }, { status: 400 });
  }
}
