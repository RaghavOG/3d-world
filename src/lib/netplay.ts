/**
 * Tiny peer-to-peer room layer for two-player online games.
 *
 * One player creates a room and gets a short room code (and a share link containing it).
 * The other player enters the code / opens the link. After the handshake all game traffic
 * flows directly between the two browsers (WebRTC data channel via PeerJS); only the initial
 * connection set-up touches PeerJS's public signalling broker. No game data or personal
 * information is sent to it - the room id is a random code.
 */
import type { DataConnection, Peer as PeerType } from 'peerjs';

export type NetState = 'idle' | 'opening' | 'waiting' | 'connecting' | 'connected' | 'closed' | 'error';

const ID_PREFIX = 'omniplay3d-';
// No 0/O/1/I so codes can be read out loud
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normaliseRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export function buildInviteLink(code: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('join', code);
  return url.toString();
}

function randomCode(): string {
  let out = '';
  const buf = new Uint32Array(5);
  crypto.getRandomValues(buf);
  for (let i = 0; i < 5; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

export class NetSession {
  public state: NetState = 'idle';
  public code = '';
  public message = '';
  public readonly role: 'host' | 'guest';

  public onState?: (state: NetState, message: string) => void;
  public onMessage?: (msg: Record<string, unknown>) => void;

  private peer: PeerType | null = null;
  private conn: DataConnection | null = null;
  private disposed = false;

  private constructor(role: 'host' | 'guest') {
    this.role = role;
  }

  private setState(state: NetState, message = '') {
    if (this.disposed && state !== 'closed') return;
    this.state = state;
    this.message = message;
    this.onState?.(state, message);
  }

  /** Create a room and wait for a friend to join. */
  public static async host(onState?: NetSession['onState']): Promise<NetSession> {
    const session = new NetSession('host');
    session.onState = onState;
    session.setState('opening', 'Creating room...');
    const { Peer } = await import('peerjs');

    const open = (attempt: number) => {
      const code = randomCode();
      const peer = new Peer(ID_PREFIX + code);
      session.peer = peer;

      peer.on('open', () => {
        session.code = code;
        session.setState('waiting', 'Waiting for your friend to join...');
      });
      peer.on('connection', (conn) => {
        // Only one opponent per room
        if (session.conn && session.conn.open) {
          conn.close();
          return;
        }
        session.attach(conn);
      });
      peer.on('error', (err: { type?: string; message?: string }) => {
        if (err.type === 'unavailable-id' && attempt < 5) {
          peer.destroy();
          open(attempt + 1);
          return;
        }
        session.setState('error', friendlyError(err));
      });
      peer.on('disconnected', () => {
        // Lost the signalling broker - existing data connection keeps working
        if (!session.conn || !session.conn.open) {
          try {
            peer.reconnect();
          } catch {
            /* ignore */
          }
        }
      });
    };
    open(0);
    return session;
  }

  /** Join an existing room by its code. */
  public static async join(rawCode: string, onState?: NetSession['onState']): Promise<NetSession> {
    const session = new NetSession('guest');
    session.onState = onState;
    session.code = normaliseRoomCode(rawCode);
    session.setState('connecting', 'Connecting to room ' + session.code + '...');
    const { Peer } = await import('peerjs');

    const peer = new Peer();
    session.peer = peer;
    peer.on('open', () => {
      const conn = peer.connect(ID_PREFIX + session.code, { reliable: true });
      session.attach(conn);
      // PeerJS never fires an error on a connection that just never opens
      setTimeout(() => {
        if (!session.disposed && session.state === 'connecting') {
          session.setState('error', 'Could not reach that room. Check the code and ask your friend to keep the room open.');
        }
      }, 15000);
    });
    peer.on('error', (err: { type?: string; message?: string }) => {
      session.setState('error', err.type === 'peer-unavailable' ? 'Room not found. Check the code.' : friendlyError(err));
    });
    return session;
  }

  private attach(conn: DataConnection) {
    this.conn = conn;
    this.setState('connecting', 'Opponent found, connecting...');
    conn.on('open', () => this.setState('connected', 'Connected'));
    conn.on('data', (data) => {
      if (data && typeof data === 'object') this.onMessage?.(data as Record<string, unknown>);
    });
    conn.on('close', () => {
      if (!this.disposed) this.setState('closed', 'Your opponent left the match.');
    });
    conn.on('error', () => {
      if (!this.disposed) this.setState('error', 'Connection problem with your opponent.');
    });
  }

  public get isOpen(): boolean {
    return !!this.conn && this.conn.open;
  }

  public send(msg: Record<string, unknown>) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        /* a dropped packet just means a stale frame */
      }
    }
  }

  public dispose() {
    this.disposed = true;
    try {
      this.conn?.close();
    } catch {
      /* ignore */
    }
    try {
      this.peer?.destroy();
    } catch {
      /* ignore */
    }
    this.conn = null;
    this.peer = null;
    this.onMessage = undefined;
  }
}

function friendlyError(err: { type?: string; message?: string }): string {
  switch (err.type) {
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'Could not reach the matchmaking server. Check your internet connection.';
    case 'browser-incompatible':
      return 'This browser does not support peer-to-peer play.';
    default:
      return err.message || 'Online play failed.';
  }
}
