'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Bot,
  Camera,
  Car,
  Check,
  Copy,
  Eye,
  Gamepad2,
  Navigation,
  Play,
  Radar,
  RefreshCw,
  Send,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
  ArrowLeft,
} from 'lucide-react';
import { MCP_CLIENT_CONFIG_SNIPPET, MCP_TOOLS_CATALOG } from '@/lib/mcpCatalog';

interface BridgeResponse {
  connected: boolean;
  updatedAt: number;
  state: Record<string, any> | null;
  screenshotBase64: string | null;
  commandResult?: { ok: boolean; message: string; at: number } | null;
}

function buildRadarLines(world: Record<string, any> | null): string {
  if (!world) {
    return 'Open IRAYA 3D (/) in another tab to stream live radar & WebGL frames.';
  }
  const px = world.isDriving && world.carPosition ? world.carPosition.x : world.playerPosition?.x ?? 0;
  const pz = world.isDriving && world.carPosition ? world.carPosition.z : world.playerPosition?.z ?? 0;
  const rows = 13;
  const cols = 31;
  const span = 160;
  const grid = Array.from({ length: rows }, () => Array(cols).fill('.'));

  const plot = (wx: number, wz: number, ch: string) => {
    const c = Math.round(((wx - px) / span + 0.5) * (cols - 1));
    const r = Math.round(((wz - pz) / span + 0.5) * (rows - 1));
    if (r >= 0 && r < rows && c >= 0 && c < cols) grid[r][c] = ch;
  };

  for (const s of world.stations || []) plot(s.x, s.z, 'H');
  for (const tv of world.trafficVehicles || []) plot(tv.x, tv.z, 'T');
  for (const rv of world.rivals || []) plot(rv.x, rv.z, 'R');
  if (world.activeRace) plot(world.activeRace.finishX, world.activeRace.finishZ, '*');
  plot(px, pz, world.isDriving ? 'C' : '@');

  return grid.map((r) => r.join('')).join('\n');
}

export const McpConsoleClient: React.FC = () => {
  const [bridge, setBridge] = useState<BridgeResponse | null>(null);
  const [autoPoll, setAutoPoll] = useState(true);
  const [cmdType, setCmdType] = useState('agent_goal');
  const [payloadText, setPayloadText] = useState(
    JSON.stringify({ goal: 'drive_to_station', stationId: 'wwe-fighters' }, null, 2)
  );
  const [lastAck, setLastAck] = useState<{ ok: boolean; message: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  const fetchState = useCallback(async (cmdId?: string) => {
    try {
      const qs = cmdId ? `&cmdId=${encodeURIComponent(cmdId)}` : '';
      const res = await fetch(`/api/mcp-bridge?role=agent${qs}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as BridgeResponse;
      setBridge(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('iraya_mcp_enabled', '1');
    } catch {
      /* ignore */
    }
    fetchState();
    if (!autoPoll) return;
    const id = setInterval(() => {
      fetchState();
    }, 1500);
    return () => clearInterval(id);
  }, [autoPoll, fetchState]);

  const sendCommand = async (type: string, payload: Record<string, unknown>) => {
    setSending(true);
    try {
      const res = await fetch('/api/mcp-bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'agent', type, payload }),
      });
      const created = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !created.id) {
        setLastAck({ ok: false, message: created.error || 'Failed to queue command' });
        return;
      }

      const deadline = Date.now() + 2600;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 180));
        const poll = await fetchState(created.id);
        if (poll?.commandResult) {
          setLastAck({ ok: poll.commandResult.ok, message: poll.commandResult.message });
          return;
        }
      }
      setLastAck({
        ok: true,
        message: 'Queued in bridge (open "/" in a browser tab so the client executes commands).',
      });
    } catch (err) {
      setLastAck({ ok: false, message: String(err) });
    } finally {
      setSending(false);
    }
  };

  const handleRunCustom = async () => {
    try {
      const parsed = JSON.parse(payloadText || '{}') as Record<string, unknown>;
      await sendCommand(cmdType, parsed);
    } catch (err) {
      setLastAck({ ok: false, message: `Invalid JSON payload: ${String(err)}` });
    }
  };

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(MCP_CLIENT_CONFIG_SNIPPET);
      setCopiedConfig(true);
      setTimeout(() => setCopiedConfig(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const world = bridge?.state?.world || null;
  const rivals: Array<Record<string, any>> = world?.rivals || [];
  const activeRace = world?.activeRace || null;
  const radarText = useMemo(() => buildRadarLines(world), [world]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-3 py-4 sm:px-6 sm:py-6">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Top Single-Screen Command Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:px-5 sm:py-4 rounded-2xl bg-slate-900/90 border border-white/10 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-fuchsia-500 flex items-center justify-center text-slate-950 shadow-lg shadow-cyan-500/20">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  IRAYA 3D — MCP Command Center
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    bridge?.connected
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      bridge?.connected ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'
                    }`}
                  />
                  {bridge?.connected ? 'Browser Session Live' : 'Waiting for Game Tab (/)'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Single-screen telemetry, WebGL vision, autonomous goals, AI rival control, and MCP server specs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => sendCommand('capture_view', {})}
              disabled={sending}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-xs font-bold text-cyan-300 transition-all"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Capture Frame</span>
            </button>
            <button
              onClick={() => setAutoPoll((p) => !p)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                autoPoll
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{autoPoll ? 'Auto-Sync ON' : 'Paused'}</span>
            </button>
            <button
              onClick={() => fetchState()}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300"
              title="Refresh Telemetry"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <Link
              href="/"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 text-xs font-black hover:brightness-110"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Open 3D City</span>
            </Link>
          </div>
        </header>

        {/* Main 3-Column Single-Screen Cockpit */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Column 1: Visual Feedback (WebGL Screenshot + Tactical Radar) */}
          <section className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Camera className="w-4 h-4" /> Live WebGL Vision
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  {bridge?.state?.viewMode || 'offline'} / {bridge?.state?.activeGameId || '-'}
                </span>
              </div>

              {bridge?.screenshotBase64 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`data:image/jpeg;base64,${bridge.screenshotBase64}`}
                  alt="Live IRAYA 3D WebGL frame"
                  className="w-full h-48 object-cover rounded-xl border border-white/10 bg-black"
                />
              ) : (
                <div className="w-full h-48 rounded-xl border border-dashed border-white/15 bg-slate-950/80 flex flex-col items-center justify-center text-center p-4 gap-2">
                  <Camera className="w-6 h-6 text-slate-500" />
                  <p className="text-xs text-slate-400">
                    Open{' '}
                    <Link href="/" className="text-cyan-400 underline font-semibold">
                      / (3D World)
                    </Link>{' '}
                    in another browser tab, then click <b>Capture Frame</b>.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Radar className="w-4 h-4" /> ASCII Tactical Radar (160m)
                </h2>
                <span className="text-[10px] font-mono text-slate-400">@/C=You H=Hub T=Traffic R=Rival</span>
              </div>
              <pre className="p-3 rounded-xl bg-slate-950 border border-white/10 text-[10px] leading-tight font-mono text-emerald-300 overflow-x-auto">
                {radarText}
              </pre>
            </div>
          </section>

          {/* Column 2: Live Telemetry + High-Level Goals + AI Rivals + Custom Runner */}
          <section className="lg:col-span-4 space-y-4">
            {/* Live State Cards */}
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" /> Live City &amp; Arena Telemetry
              </h2>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Player Pose</div>
                  <div className="font-mono font-bold text-white mt-0.5">
                    {world
                      ? `(${world.playerPosition?.x ?? 0}, ${world.playerPosition?.z ?? 0})`
                      : 'Disconnected'}
                  </div>
                  <div className="text-[11px] text-cyan-300">
                    {world?.isDriving ? `Driving • ${world.carSpeedKmh} km/h` : `On Foot • ${world?.playerHealth ?? 100} HP`}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">City Traffic &amp; Crowd</div>
                  <div className="font-mono font-bold text-white mt-0.5">
                    {world ? `${world.trafficVehicles?.length ?? 0} Cars • ${world.roamingCitizenCount ?? 0} Bots` : '-'}
                  </div>
                  <div className="text-[11px] text-amber-300 truncate">
                    {world?.autodriveGoal
                      ? `Goal: ${world.autodriveGoal.label} (${world.autodriveGoal.remainingM}m)`
                      : world?.nearbyStation?.title || 'Roaming Free'}
                  </div>
                </div>
              </div>

              {/* Active AI Rivals & Street Race */}
              {rivals.length > 0 && (
                <div className="p-2.5 rounded-xl bg-fuchsia-950/30 border border-fuchsia-500/30 space-y-1 text-xs">
                  <div className="flex items-center justify-between font-bold text-fuchsia-300">
                    <span>AI Rivals ({rivals.length})</span>
                    {world?.spectatingRivalId && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-fuchsia-500/30 text-white">
                        SPECTATING
                      </span>
                    )}
                  </div>
                  {rivals.map((rv) => (
                    <div key={rv.id} className="flex justify-between font-mono text-[11px] text-slate-200">
                      <span>
                        {rv.name} [{rv.mode}]
                      </span>
                      <span>
                        ({rv.x}, {rv.z}) • {rv.mode === 'car' ? `${rv.speedKmh} km/h` : `${rv.health} HP`}
                      </span>
                    </div>
                  ))}
                  {activeRace && (
                    <div className="pt-1 border-t border-fuchsia-500/20 text-[11px] text-amber-300 font-semibold flex justify-between">
                      <span>Race -&gt; {activeRace.stationTitle}</span>
                      <span>
                        You {activeRace.playerDistM}m vs {activeRace.rivalDistM}m
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Minigame Snapshot */}
              {(bridge?.state?.wwe || bridge?.state?.connect4 || bridge?.state?.tictactoe) && (
                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-cyan-500/20 text-[11px] font-mono text-slate-300">
                  {bridge.state.wwe && (
                    <div>
                      WWE [{bridge.state.wwe.phase}] P1={bridge.state.wwe.p1Health}HP / P2=
                      {bridge.state.wwe.p2Health}HP (dist {bridge.state.wwe.distance}m)
                    </div>
                  )}
                  {bridge.state.connect4 && (
                    <div>
                      Connect 4: turn={bridge.state.connect4.currentTurn} | validCols=[
                      {(bridge.state.connect4.validCols || []).join(',')}]
                    </div>
                  )}
                  {bridge.state.tictactoe && (
                    <div>
                      Tic-Tac-Toe: turn={bridge.state.tictactoe.currentTurn} | empty=[
                      {(bridge.state.tictactoe.emptyCells || []).join(',')}]
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Goal & Rival Controls */}
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Navigation className="w-4 h-4" /> High-Level Goals &amp; AI Rivals
              </h2>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                <button
                  onClick={() => sendCommand('agent_goal', { goal: 'drive_to_station', stationId: 'wwe-fighters' })}
                  className="px-2.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 flex items-center gap-1.5"
                >
                  <Car className="w-3.5 h-3.5 shrink-0" /> Drive -&gt; WWE
                </button>
                <button
                  onClick={() => sendCommand('agent_goal', { goal: 'hijack_nearest_car' })}
                  className="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 flex items-center gap-1.5"
                >
                  <Car className="w-3.5 h-3.5 shrink-0" /> Hijack Road Car
                </button>
                <button
                  onClick={() => sendCommand('agent_goal', { goal: 'play_full_turn' })}
                  className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 flex items-center gap-1.5"
                >
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" /> Play Full Turn
                </button>
                <button
                  onClick={() => sendCommand('agent_goal', { goal: 'combo_attack' })}
                  className="px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 flex items-center gap-1.5"
                >
                  <Swords className="w-3.5 h-3.5 shrink-0" /> WWE Combo
                </button>
                <button
                  onClick={() =>
                    sendCommand('rival_agent', {
                      action: 'possess_rival',
                      name: 'Nova-AI',
                      mode: 'car',
                      vehicleId: 'hyper-gt',
                    })
                  }
                  className="px-2.5 py-2 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-500/30 text-fuchsia-200 flex items-center gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" /> Spawn Rival Car
                </button>
                <button
                  onClick={() => sendCommand('rival_agent', { action: 'start_race', stationId: 'wwe-fighters' })}
                  className="px-2.5 py-2 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-500/30 text-fuchsia-200 flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" /> Race Rival -&gt; WWE
                </button>
                <button
                  onClick={() => sendCommand('rival_agent', { action: 'spectate', target: 'rival' })}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" /> Spectate Rival
                </button>
                <button
                  onClick={() => sendCommand('rival_agent', { action: 'release_rival' })}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 text-slate-300 flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" /> Release Rival
                </button>
              </div>
            </div>

            {/* Live JSON Command Tester */}
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-cyan-400" /> JSON Tool Console
                </h2>
                <select
                  value={cmdType}
                  onChange={(e) => setCmdType(e.target.value)}
                  className="px-2 py-1 rounded-lg bg-slate-950 border border-white/15 text-xs text-cyan-300 font-mono"
                >
                  {MCP_TOOLS_CATALOG.filter((t) => t.bridgeType !== 'capture_view').map((t) => (
                    <option key={t.name} value={t.bridgeType}>
                      {t.bridgeType}
                    </option>
                  ))}
                  <option value="capture_view">capture_view</option>
                </select>
              </div>

              <textarea
                rows={4}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono text-emerald-300 focus:outline-none focus:border-cyan-400"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={handleRunCustom}
                  disabled={sending}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black transition-all disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Execute Command'}</span>
                </button>
                {lastAck && (
                  <span
                    className={`text-[11px] font-mono truncate ${
                      lastAck.ok ? 'text-emerald-300' : 'text-rose-400'
                    }`}
                    title={lastAck.message}
                  >
                    {lastAck.ok ? 'OK:' : 'ERR:'} {lastAck.message}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Column 3: All 8 MCP Tools Reference + Client Config */}
          <section className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  MCP Stdio Server Config
                </h2>
                <button
                  onClick={handleCopyConfig}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-cyan-300 font-semibold"
                >
                  {copiedConfig ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedConfig ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-slate-950 border border-white/10 text-[11px] font-mono text-cyan-200 overflow-x-auto">
                {MCP_CLIENT_CONFIG_SNIPPET}
              </pre>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-400 font-mono">
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-white/10">CLI: npm run mcp</span>
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-white/10">
                  Bridge: /api/mcp-bridge
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-4 space-y-2.5 max-h-[540px] overflow-y-auto">
              <h2 className="text-xs font-black uppercase tracking-wider text-fuchsia-300">
                All {MCP_TOOLS_CATALOG.length} Exposed MCP Tools
              </h2>
              <div className="space-y-2">
                {MCP_TOOLS_CATALOG.map((tool) => (
                  <div
                    key={tool.name}
                    className="p-2.5 rounded-xl bg-slate-950/80 border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-300">{tool.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-400">
                          {tool.category}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setCmdType(tool.bridgeType);
                          setPayloadText(JSON.stringify(tool.examplePayload, null, 2));
                        }}
                        className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-semibold"
                      >
                        Load
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{tool.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
