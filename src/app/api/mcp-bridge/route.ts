import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export interface McpCommand {
  id: string;
  type: string;
  payload?: Record<string, unknown>;
  createdAt: number;
}

interface BridgeStore {
  state: Record<string, unknown> | null;
  screenshotBase64: string | null;
  updatedAt: number;
  agentActiveUntil: number;
  captureRequested: boolean;
  commands: McpCommand[];
  results: Record<string, { ok: boolean; message: string; at: number }>;
}

const BRIDGE_USERNAME = '__iraya_mcp_bridge__';
const CMD_TTL_MS = 5 * 60 * 1000;

const g = globalThis as unknown as {
  __irayaMcpBridge?: BridgeStore;
  __irayaMcpUserId?: string;
};
if (!g.__irayaMcpBridge) {
  g.__irayaMcpBridge = {
    state: null,
    screenshotBase64: null,
    updatedAt: 0,
    agentActiveUntil: 0,
    captureRequested: false,
    commands: [],
    results: {},
  };
}

function hasRemoteDb(): boolean {
  return Boolean(
    process.env.DATABASE_URL &&
      !process.env.DATABASE_URL.includes('localhost:5432') &&
      !process.env.DATABASE_URL.includes('127.0.0.1:5432')
  );
}

async function getBridgeUserId(): Promise<string | null> {
  if (!hasRemoteDb()) return null;
  if (g.__irayaMcpUserId) return g.__irayaMcpUserId;
  try {
    const user = await prisma.user.upsert({
      where: { username: BRIDGE_USERNAME },
      update: {},
      create: { username: BRIDGE_USERNAME },
      select: { id: true },
    });
    g.__irayaMcpUserId = user.id;
    return user.id;
  } catch {
    return null;
  }
}

async function upsertSingletonSession(userId: string, gameId: string, gameState: Record<string, unknown>) {
  const existing = await prisma.gameSession.findFirst({
    where: { userId, gameId },
    select: { id: true, gameState: true },
  });
  if (existing) {
    await prisma.gameSession.update({
      where: { id: existing.id },
      data: { gameState: gameState as never, isComplete: false },
    });
  } else {
    await prisma.gameSession.create({
      data: { userId, gameId, gameState: gameState as never, isComplete: false },
    });
  }
}

export async function GET(req: Request) {
  const store = g.__irayaMcpBridge!;
  const { searchParams } = new URL(req.url);
  const role = searchParams.get('role') || 'agent';
  const userId = await getBridgeUserId();

  if (userId) {
    try {
      if (role === 'browser') {
        const agentRow = await prisma.gameSession.findFirst({
          where: { userId, gameId: 'mcp:agent' },
          select: { id: true, gameState: true },
        });
        const agentState = (agentRow?.gameState || {}) as {
          agentActiveUntil?: number;
          captureRequested?: boolean;
        };
        const captureRequested = !!agentState.captureRequested;
        if (agentRow && captureRequested) {
          await prisma.gameSession.update({
            where: { id: agentRow.id },
            data: {
              gameState: {
                agentActiveUntil: agentState.agentActiveUntil || 0,
                captureRequested: false,
              } as never,
            },
          });
        }

        const cmdRows = await prisma.gameSession.findMany({
          where: { userId, gameId: { startsWith: 'mcp:cmd:' }, isComplete: false },
          orderBy: { updatedAt: 'asc' },
          take: 25,
        });
        const commands: McpCommand[] = [];
        const idsToMark: string[] = [];
        for (const r of cmdRows) {
          idsToMark.push(r.id);
          const payload = (r.gameState || {}) as Partial<McpCommand>;
          if (payload.id && payload.type) {
            commands.push({
              id: payload.id,
              type: payload.type,
              payload: payload.payload || {},
              createdAt: Number(payload.createdAt || Date.now()),
            });
          }
        }
        if (idsToMark.length > 0) {
          await prisma.gameSession.updateMany({
            where: { id: { in: idsToMark } },
            data: { isComplete: true },
          });
        }

        if (Math.random() < 0.08) {
          await prisma.gameSession.deleteMany({
            where: {
              userId,
              isComplete: true,
              updatedAt: { lt: new Date(Date.now() - CMD_TTL_MS) },
            },
          });
        }

        return NextResponse.json({
          active: Date.now() < Number(agentState.agentActiveUntil || 0),
          commands,
          captureRequested,
        });
      }

      // role === 'agent'
      const prevAgent = await prisma.gameSession.findFirst({
        where: { userId, gameId: 'mcp:agent' },
        select: { id: true, gameState: true },
      });
      const prevCapture = !!(prevAgent?.gameState as { captureRequested?: boolean } | null)?.captureRequested;
      await upsertSingletonSession(userId, 'mcp:agent', {
        agentActiveUntil: Date.now() + 30_000,
        captureRequested: prevCapture,
      });

      const wantShot = searchParams.get('shot') !== '0';
      const stateRow = await prisma.gameSession.findFirst({
        where: { userId, gameId: 'mcp:state' },
        select: { gameState: true },
      });
      const snap = (stateRow?.gameState || {}) as {
        state?: Record<string, unknown> | null;
        screenshotBase64?: string | null;
        updatedAt?: number;
      };
      let screenshotBase64: string | null = null;
      if (wantShot) {
        const shotRow = await prisma.gameSession.findFirst({
          where: { userId, gameId: 'mcp:shot' },
          select: { gameState: true },
        });
        const shotData = (shotRow?.gameState || {}) as { screenshotBase64?: string | null };
        screenshotBase64 = shotData.screenshotBase64 || snap.screenshotBase64 || null;
      }
      const updatedAt = Number(snap.updatedAt || 0);
      const cmdId = searchParams.get('cmdId');
      let commandResult: { ok: boolean; message: string; at: number } | null = null;
      if (cmdId) {
        const ackRow = await prisma.gameSession.findFirst({
          where: { userId, gameId: `mcp:ack:${cmdId}` },
          select: { gameState: true },
        });
        if (ackRow?.gameState) {
          commandResult = ackRow.gameState as { ok: boolean; message: string; at: number };
        }
      }

      return NextResponse.json({
        connected: Date.now() - updatedAt < 7000,
        updatedAt,
        state: snap.state || null,
        screenshotBase64,
        commandResult,
      });
    } catch {
      /* fall back to in-memory store */
    }
  }

  if (role === 'browser') {
    const commands = store.commands.splice(0, store.commands.length);
    const captureRequested = store.captureRequested;
    store.captureRequested = false;
    return NextResponse.json({
      active: Date.now() < store.agentActiveUntil,
      commands,
      captureRequested,
    });
  }

  // role === 'agent'
  const wantShot = searchParams.get('shot') !== '0';
  store.agentActiveUntil = Date.now() + 30_000;
  const cmdId = searchParams.get('cmdId');
  return NextResponse.json({
    connected: Date.now() - store.updatedAt < 5000,
    updatedAt: store.updatedAt,
    state: store.state,
    screenshotBase64: wantShot ? store.screenshotBase64 : null,
    commandResult: cmdId ? store.results[cmdId] || null : null,
  });
}

export async function POST(req: Request) {
  const store = g.__irayaMcpBridge!;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const role = body.role;
    const userId = await getBridgeUserId();

    if (userId) {
      try {
        if (role === 'browser') {
          const nextState =
            body.state && typeof body.state === 'object'
              ? (body.state as Record<string, unknown>)
              : null;
          if (nextState) {
            await upsertSingletonSession(userId, 'mcp:state', {
              state: nextState,
              updatedAt: Date.now(),
            });
          } else {
            const prevRow = await prisma.gameSession.findFirst({
              where: { userId, gameId: 'mcp:state' },
              select: { gameState: true },
            });
            const prev = (prevRow?.gameState || {}) as { state?: Record<string, unknown> | null };
            await upsertSingletonSession(userId, 'mcp:state', {
              state: prev.state || null,
              updatedAt: Date.now(),
            });
          }

          if (typeof body.screenshotBase64 === 'string' && body.screenshotBase64.length > 0) {
            await upsertSingletonSession(userId, 'mcp:shot', {
              screenshotBase64: body.screenshotBase64,
              updatedAt: Date.now(),
            });
          }

          if (Array.isArray(body.acks)) {
            for (const ack of body.acks as Array<{ id: string; ok: boolean; message: string }>) {
              if (ack?.id) {
                await prisma.gameSession.create({
                  data: {
                    userId,
                    gameId: `mcp:ack:${ack.id}`,
                    gameState: { ok: !!ack.ok, message: String(ack.message || ''), at: Date.now() } as never,
                    isComplete: true,
                  },
                });
              }
            }
          }
          return NextResponse.json({ ok: true, persisted: true });
        }

        // role === 'agent'
        const type = String(body.type || '');
        if (!type) {
          return NextResponse.json({ error: 'Missing command type' }, { status: 400 });
        }

        const prevAgent = await prisma.gameSession.findFirst({
          where: { userId, gameId: 'mcp:agent' },
          select: { gameState: true },
        });
        const prevCapture = !!(prevAgent?.gameState as { captureRequested?: boolean } | null)?.captureRequested;
        await upsertSingletonSession(userId, 'mcp:agent', {
          agentActiveUntil: Date.now() + 30_000,
          captureRequested: type === 'capture_view' ? true : prevCapture,
        });

        const id = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await prisma.gameSession.create({
          data: {
            userId,
            gameId: `mcp:cmd:${id}`,
            gameState: {
              id,
              type,
              payload: (body.payload as Record<string, unknown>) || {},
              createdAt: Date.now(),
            } as never,
            isComplete: false,
          },
        });
        return NextResponse.json({ ok: true, id, persisted: true });
      } catch {
        /* fall back to in-memory store */
      }
    }

    if (role === 'browser') {
      if (body.state && typeof body.state === 'object') {
        store.state = body.state as Record<string, unknown>;
      }
      if (typeof body.screenshotBase64 === 'string' && body.screenshotBase64.length > 0) {
        store.screenshotBase64 = body.screenshotBase64;
      }
      if (Array.isArray(body.acks)) {
        for (const ack of body.acks as Array<{ id: string; ok: boolean; message: string }>) {
          if (ack?.id) {
            store.results[ack.id] = { ok: !!ack.ok, message: String(ack.message || ''), at: Date.now() };
          }
        }
      }
      store.updatedAt = Date.now();
      return NextResponse.json({ ok: true });
    }

    // role === 'agent'
    store.agentActiveUntil = Date.now() + 30_000;
    const type = String(body.type || '');
    if (!type) {
      return NextResponse.json({ error: 'Missing command type' }, { status: 400 });
    }

    if (type === 'capture_view') {
      store.captureRequested = true;
    }

    const resultKeys = Object.keys(store.results);
    if (resultKeys.length > 60) {
      for (const oldKey of resultKeys.slice(0, resultKeys.length - 40)) {
        delete store.results[oldKey];
      }
    }

    const id = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    store.commands.push({
      id,
      type,
      payload: (body.payload as Record<string, unknown>) || {},
      createdAt: Date.now(),
    });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
