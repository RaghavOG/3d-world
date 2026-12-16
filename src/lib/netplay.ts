/**
 * Dual-transport peer room layer for two-player online games.
 *
 * Primary: Direct WebRTC DataChannel via PeerJS with multi-STUN + TURN (UDP/TCP/TLS 443)
 * so cross-network NAT traversal works reliably across deployed origins and mobile networks.
 *
 * Automatic Fallback: If symmetric NAT / strict firewall blocks direct P2P or TURN after 6s
 * (or ICE fails), NetSession seamlessly promotes both peers onto the HTTPS `/api/netplay`
 * relay so the room never stalls in "Connecting".
 */
import type { DataConnection, Peer as PeerType, PeerJSOption } from 'peerjs';

export type NetState = 'idle' | 'opening' | 'waiting' | 'connecting' | 'connected' | 'closed' | 'error';
export type NetTransport = 'webrtc' | 'relay';

const ID_PREFIX = 'iraya3d-';
// No 0/O/1/I so codes can be read out loud
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [...DEFAULT_ICE_SERVERS];
  if (typeof process !== 'undefined' && process.env) {
    const customJson = process.env.NEXT_PUBLIC_ICE_SERVERS;
    if (customJson) {
      try {
        const parsed = JSON.parse(customJson) as RTCIceServer[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        // Fall through to defaults
      }
    }
    const turnUrl = process.env.NEXT_PUBLIC_TURN_URL;
    if (turnUrl) {
      servers.unshift({
        urls: turnUrl,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME || undefined,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || undefined,
      });
    }
  }
  return servers;
}

export async function fetchRuntimeIceServers(): Promise<RTCIceServer[]> {
  const base = buildIceServers();
  if (typeof window === 'undefined') return base;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch('/api/netplay?action=ice', { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { iceServers?: RTCIceServer[] };
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        return [...data.iceServers, ...base];
      }
    }
  } catch {
    /* ignore timeout */
  }
  return base;
}

export function buildPeerOptions(iceServers?: RTCIceServer[]): PeerJSOption {
  return {
    host: '0.peerjs.com',
    port: 443,
    path: '/',
    secure: true,
    config: {
      iceServers: iceServers && iceServers.length > 0 ? iceServers : buildIceServers(),
      iceCandidatePoolSize: 4,
    },
  };
}

export function normaliseRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export function buildInviteLink(code: string, game?: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('join', code);
  if (game) url.searchParams.set('game', game);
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
  public transport: NetTransport = 'webrtc';
  public code = '';
  public message = '';
  public readonly role: 'host' | 'guest';

  public onState?: (state: NetState, message: string) => void;
  public onMessage?: (msg: Record<string, unknown>) => void;

  private peer: PeerType | null = null;
  private conn: DataConnection | null = null;
  private disposed = false;

  // Fallback HTTPS relay state
  private relayActive = false;
  private relaySeq = 0;
  private relayOutbox: Record<string, unknown>[] = [];
  private relayPollTimer: ReturnType<typeof setTimeout> | null = null;
  private relayFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private relayPromoteTimerId: ReturnType<typeof setTimeout> | null = null;

  private constructor(role: 'host' | 'guest') {
    this.role = role;
  }

  private setState(state: NetState, message = '') {
    if (this.disposed && state !== 'closed') return;
    this.state = state;
    this.message = message;
    this.onState?.(state, message);
  }

  /** Create a room and wait for a friend to join (WebRTC P2P + HTTPS relay standby). */
  public static async host(onState?: NetSession['onState']): Promise<NetSession> {
    const session = new NetSession('host');
    session.onState = onState;
    session.setState('opening', 'Creating room...');
    const [{ Peer }, runtimeIce] = await Promise.all([import('peerjs'), fetchRuntimeIceServers()]);
    const peerOpts = buildPeerOptions(runtimeIce);

    const open = (attempt: number) => {
      const code = randomCode();
      const peer = new Peer(ID_PREFIX + code, peerOpts);
      session.peer = peer;

      peer.on('open', () => {
        session.code = code;
        session.setState('waiting', 'Waiting for your friend to join...');
        void session.announceRelayRoom();
        session.startRelayStandby();
      });
      peer.on('connection', (conn) => {
        if (session.relayActive || (session.conn && session.conn.open)) {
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
        if (session.relayActive) return;
        session.setState('error', friendlyError(err));
      });
      peer.on('disconnected', () => {
        if (!session.disposed && !session.relayActive && (!session.conn || !session.conn.open)) {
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

  /** Join an existing room by its code (tries direct WebRTC STUN/TURN, auto-falls back to HTTPS relay). */
  public static async join(rawCode: string, onState?: NetSession['onState']): Promise<NetSession> {
    const session = new NetSession('guest');
    session.onState = onState;
    session.code = normaliseRoomCode(rawCode);
    session.setState('connecting', 'Connecting to room ' + session.code + '...');
    const [{ Peer }, runtimeIce] = await Promise.all([import('peerjs'), fetchRuntimeIceServers()]);
    const peer = new Peer(buildPeerOptions(runtimeIce));
    session.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(ID_PREFIX + session.code, {
        reliable: true,
        serialization: 'json',
      });
      session.attach(conn);

      // If strict NAT blocks direct P2P within 4.5s, auto-promote to HTTPS Cloud Relay
      session.relayPromoteTimerId = setTimeout(() => {
        if (!session.disposed && session.state === 'connecting' && !session.relayActive) {
          void session.promoteGuestToRelay('Switching to Cloud Relay (NAT/firewall)...');
        }
      }, 4500);

      // Final hard timeout if neither WebRTC nor Cloud Relay opens
      session.connectTimeoutId = setTimeout(() => {
        if (!session.disposed && session.state === 'connecting') {
          session.setState(
            'error',
            'Could not reach that room. Check the code and ask your friend to keep the room open.'
          );
        }
      }, 15000);
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (session.disposed || session.relayActive) return;
      if (err.type === 'peer-unavailable') {
        // Check once if the room exists on the HTTPS relay before failing
        void session.promoteGuestToRelay('Trying Cloud Relay...').then((ok) => {
          if (!ok && !session.disposed && session.state !== 'connected') {
            session.setState('error', 'Room not found. Check the code.');
          }
        });
        return;
      }
      session.setState('error', friendlyError(err));
    });
    return session;
  }

  private clearTimers() {
    if (this.relayPromoteTimerId) {
      clearTimeout(this.relayPromoteTimerId);
      this.relayPromoteTimerId = null;
    }
    if (this.connectTimeoutId) {
      clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
    if (this.relayPollTimer) {
      clearTimeout(this.relayPollTimer);
      this.relayPollTimer = null;
    }
    if (this.relayFlushTimer) {
      clearTimeout(this.relayFlushTimer);
      this.relayFlushTimer = null;
    }
  }

  private attach(conn: DataConnection) {
    this.conn = conn;
    this.setState('connecting', 'Opponent found, negotiating P2P...');

    // PeerJS 1.5 exposes iceStateChanged directly on DataConnection (more reliable than early peerConnection access)
    conn.on('iceStateChanged', (iceState: RTCIceConnectionState) => {
      if (this.disposed || this.relayActive) return;
      if (iceState === 'failed' || iceState === 'disconnected') {
        if (this.role === 'guest') {
          void this.promoteGuestToRelay('P2P NAT blocked — connecting via Cloud Relay...');
        }
      }
    });

    // Fallback check on underlying RTCPeerConnection if already created
    const pc = (conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc) {
      pc.addEventListener('iceconnectionstatechange', () => {
        if (this.disposed || this.relayActive) return;
        if (pc.iceConnectionState === 'failed') {
          if (this.role === 'guest') {
            void this.promoteGuestToRelay('P2P NAT blocked — connecting via Cloud Relay...');
          }
        }
      });
    }

    conn.on('open', () => {
      if (this.relayActive) {
        conn.close();
        return;
      }
      this.transport = 'webrtc';
      if (this.relayPromoteTimerId) {
        clearTimeout(this.relayPromoteTimerId);
        this.relayPromoteTimerId = null;
      }
      if (this.connectTimeoutId) {
        clearTimeout(this.connectTimeoutId);
        this.connectTimeoutId = null;
      }
      if (this.relayPollTimer) {
        clearTimeout(this.relayPollTimer);
        this.relayPollTimer = null;
      }
      this.setState('connected', 'Connected (P2P Direct)');
    });
    conn.on('data', (data) => {
      if (data && typeof data === 'object') this.onMessage?.(data as Record<string, unknown>);
    });
    conn.on('close', () => {
      if (!this.disposed && !this.relayActive) {
        this.setState('closed', 'Your opponent left the match.');
      }
    });
    conn.on('error', () => {
      if (!this.disposed && !this.relayActive && this.state === 'connected') {
        this.setState('error', 'Connection problem with your opponent.');
      }
    });
  }

  private async announceRelayRoom() {
    if (!this.code || this.disposed) return;
    try {
      await fetch('/api/netplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: this.code, role: 'host', action: 'create' }),
      });
    } catch {
      /* optional relay */
    }
  }

  /** Host listens gently on /api/netplay while waiting so if Guest falls back to relay, Host follows seamlessly */
  private startRelayStandby() {
    if (this.disposed || this.role !== 'host') return;
    const poll = async () => {
      if (this.disposed || (!this.relayActive && this.state === 'connected' && this.transport === 'webrtc')) {
        return;
      }
      try {
        const res = await fetch(
          `/api/netplay?room=${encodeURIComponent(this.code)}&role=${this.role}&since=${this.relaySeq}`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            exists: boolean;
            messages: Array<{ seq: number; msg: Record<string, unknown> }>;
            nextSeq: number;
          };
          if (typeof data.nextSeq === 'number' && data.nextSeq > this.relaySeq) {
            this.relaySeq = data.nextSeq;
          }
          for (const env of data.messages || []) {
            if (env.msg.__sys === 'relay_hello') {
              this.relayActive = true;
              this.transport = 'relay';
              try {
                this.conn?.close();
              } catch {
                /* ignore */
              }
              await this.postRelayMessages([{ __sys: 'relay_ack' }]);
              this.setState('connected', 'Connected (Cloud Relay)');
            } else if (env.msg.__sys === 'relay_bye') {
              if (!this.disposed) this.setState('closed', 'Your opponent left the match.');
              return;
            } else {
              this.onMessage?.(env.msg);
            }
          }
        }
      } catch {
        /* transient */
      } finally {
        if (!this.disposed && !(this.state === 'connected' && this.transport === 'webrtc')) {
          const interval = this.relayActive ? 75 : 850;
          this.relayPollTimer = setTimeout(poll, interval);
        }
      }
    };
    this.relayPollTimer = setTimeout(poll, 700);
  }

  private async promoteGuestToRelay(statusMsg: string): Promise<boolean> {
    if (this.disposed || this.relayActive || this.state === 'connected') return false;
    this.setState('connecting', statusMsg);
    try {
      const checkRes = await fetch(
        `/api/netplay?room=${encodeURIComponent(this.code)}&role=guest&since=0`,
        { cache: 'no-store' }
      );
      if (!checkRes.ok) return false;
      const check = (await checkRes.json()) as { exists: boolean; hostAlive: boolean; nextSeq: number };
      if (!check.exists) return false;

      this.relayActive = true;
      this.transport = 'relay';
      this.relaySeq = check.nextSeq || 0;
      try {
        this.conn?.close();
      } catch {
        /* ignore */
      }

      await this.postRelayMessages([{ __sys: 'relay_hello' }]);

      const poll = async () => {
        if (this.disposed) return;
        try {
          const res = await fetch(
            `/api/netplay?room=${encodeURIComponent(this.code)}&role=guest&since=${this.relaySeq}`,
            { cache: 'no-store' }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              exists: boolean;
              messages: Array<{ seq: number; msg: Record<string, unknown> }>;
              nextSeq: number;
            };
            if (!data.exists && this.state === 'connected') {
              this.setState('closed', 'Your opponent left the match.');
              return;
            }
            if (typeof data.nextSeq === 'number' && data.nextSeq > this.relaySeq) {
              this.relaySeq = data.nextSeq;
            }
            for (const env of data.messages || []) {
              if (env.msg.__sys === 'relay_ack') {
                if (this.connectTimeoutId) {
                  clearTimeout(this.connectTimeoutId);
                  this.connectTimeoutId = null;
                }
                this.setState('connected', 'Connected (Cloud Relay)');
              } else if (env.msg.__sys === 'relay_bye') {
                if (!this.disposed) this.setState('closed', 'Your opponent left the match.');
                return;
              } else {
                this.onMessage?.(env.msg);
              }
            }
          }
        } catch {
          /* transient */
        } finally {
          if (!this.disposed) {
            this.relayPollTimer = setTimeout(poll, 75);
          }
        }
      };
      this.relayPollTimer = setTimeout(poll, 80);
      return true;
    } catch {
      return false;
    }
  }

  private async postRelayMessages(messages: Record<string, unknown>[]) {
    if (!this.code || this.disposed) return;
    try {
      await fetch('/api/netplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room: this.code,
          role: this.role,
          action: 'send',
          messages,
        }),
      });
    } catch {
      /* dropped frame */
    }
  }

  public get isOpen(): boolean {
    if (this.relayActive && this.state === 'connected') return true;
    return !!this.conn && this.conn.open;
  }

  public send(msg: Record<string, unknown>) {
    if (this.relayActive) {
      this.relayOutbox.push(msg);
      if (!this.relayFlushTimer) {
        this.relayFlushTimer = setTimeout(() => {
          this.relayFlushTimer = null;
          if (this.relayOutbox.length === 0) return;
          const batch = this.relayOutbox.splice(0, this.relayOutbox.length);
          void this.postRelayMessages(batch);
        }, 45);
      }
      return;
    }

    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        /* a dropped packet just means a stale frame */
      }
    }
  }

  public dispose() {
    const wasRelay = this.relayActive;
    const roomCode = this.code;
    const role = this.role;
    this.disposed = true;
    this.clearTimers();

    if (wasRelay && roomCode) {
      void fetch('/api/netplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room: roomCode,
          role,
          action: role === 'host' ? 'close' : 'send',
          messages: role === 'guest' ? [{ __sys: 'relay_bye' }] : undefined,
        }),
      }).catch(() => {});
    }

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
