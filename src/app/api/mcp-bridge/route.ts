import { NextResponse } from 'next/server';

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

const g = globalThis as unknown as { __irayaMcpBridge?: BridgeStore };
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

export async function GET(req: Request) {
  const store = g.__irayaMcpBridge!;
  const { searchParams } = new URL(req.url);
  const role = searchParams.get('role') || 'agent';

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
  store.agentActiveUntil = Date.now() + 30_000;
  const cmdId = searchParams.get('cmdId');
  return NextResponse.json({
    connected: Date.now() - store.updatedAt < 5000,
    updatedAt: store.updatedAt,
    state: store.state,
    screenshotBase64: store.screenshotBase64,
    commandResult: cmdId ? store.results[cmdId] || null : null,
  });
}

export async function POST(req: Request) {
  const store = g.__irayaMcpBridge!;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const role = body.role;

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

    // Bound stored command acks to keep bridge memory lean over long sessions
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
