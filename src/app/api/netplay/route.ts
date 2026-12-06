import { NextResponse } from 'next/server';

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

const g = globalThis as unknown as { __irayaNetRooms?: Map<string, RelayRoom> };
if (!g.__irayaNetRooms) {
  g.__irayaNetRooms = new Map<string, RelayRoom>();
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

export async function GET(req: Request) {
  const rooms = g.__irayaNetRooms!;
  const now = Date.now();
  pruneExpiredRooms(rooms, now);

  const { searchParams } = new URL(req.url);
  const code = (searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const role = searchParams.get('role') === 'guest' ? 'guest' : 'host';
  const since = Number(searchParams.get('since') || '0') || 0;

  if (code.length < 4) {
    return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
  }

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

    if (body.action === 'close') {
      rooms.delete(code);
      return NextResponse.json({ ok: true });
    }

    const room = body.action === 'create' || role === 'host'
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
