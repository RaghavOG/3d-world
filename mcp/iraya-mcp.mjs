#!/usr/bin/env node
/**
 * IRAYA 3D — Model Context Protocol (MCP) Stdio Server
 * Allows AI agents (Claude Desktop, Cursor, Antigravity, etc.) to inspect,
 * visualize (radar + live WebGL screenshots), navigate, drive/hijack cars,
 * and play mini-games inside the live IRAYA 3D browser session.
 */

import readline from 'node:readline';

const BASE_URL = process.env.IRAYA_URL || 'http://localhost:3001';

const TOOLS = [
  {
    name: 'get_world_state',
    description:
      'Reads live telemetry from the running IRAYA 3D session: player position, speed, vehicle/autodrive state, nearby gaming hubs, nearby cars/traffic, roaming bots, and active mini-game status.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'visualize_world',
    description:
      'Captures a live JPEG screenshot of the 3D WebGL viewport and builds an ASCII tactical radar map showing Gaming Hubs, traffic cars, and the player.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'move_player',
    description: 'Walk, run, or jump on foot inside the 3D city.',
    inputSchema: {
      type: 'object',
      properties: {
        forward: { type: 'boolean' },
        backward: { type: 'boolean' },
        left: { type: 'boolean' },
        right: { type: 'boolean' },
        sprint: { type: 'boolean' },
        jump: { type: 'boolean' },
        durationMs: { type: 'number', description: 'Hold duration in ms (100-3000)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'teleport',
    description: 'Fast-travel the player (and car if driving) to a Gaming Hub, Scenic Highway, or (x, z) coordinates.',
    inputSchema: {
      type: 'object',
      properties: {
        stationId: {
          type: 'string',
          description: 'e.g. wwe-fighters, tictactoe-3d, connect4-3d, chess-3d, bowling, pool-8ball, or highway',
        },
        x: { type: 'number' },
        z: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'vehicle_action',
    description: 'Enter/hijack a nearby parked or running road car, drive it, toggle autodrive, or exit.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['enter_or_hijack', 'drive', 'toggle_autodrive', 'exit'],
        },
        throttle: { type: 'number', description: '1=gas, -1=brake/reverse, 0=coast' },
        steer: { type: 'number', description: '-1=left, 1=right, 0=straight' },
        handbrake: { type: 'boolean' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'play_minigame',
    description:
      'Launch a 3D mini-game, exit back to the 3D city, or perform single moves, tactical full turns (play_full_turn), or WWE combos (combo_attack).',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'launch',
            'exit_to_world',
            'tictactoe_move',
            'connect4_drop',
            'play_full_turn',
            'wwe_start',
            'wwe_action',
            'combo_attack',
            'arcade_action',
            'chess_move',
          ],
        },
        gameId: {
          type: 'string',
          enum: [
            'wwe-fighters',
            'tictactoe-3d',
            'connect4-3d',
            'tower-stacker',
            'air-hockey',
            'darts-501',
            'mini-golf',
            'bowling',
            'chess-3d',
            'pool-8ball',
            'table-tennis',
          ],
        },
        arcadeOp: { type: 'string', enum: ['trigger', 'nudge', 'reset', 'set_difficulty'] },
        fr: { type: 'number', description: 'Chess from-row (0-7)' },
        fc: { type: 'number', description: 'Chess from-col (0-7)' },
        tr: { type: 'number', description: 'Chess to-row (0-7)' },
        tc: { type: 'number', description: 'Chess to-col (0-7)' },
        index: { type: 'number', description: 'Tic-Tac-Toe cell index 0-8 (optional for play_full_turn)' },
        col: { type: 'number', description: 'Connect 4 column 0-6 (optional for play_full_turn)' },
        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
        wweMove: { type: 'string', enum: ['punch', 'kick', 'finisher', 'guard_on', 'guard_off', 'move'] },
        sequence: {
          type: 'array',
          items: { type: 'string', enum: ['punch', 'kick', 'finisher'] },
          description: 'Optional attack sequence for combo_attack (defaults to punch->punch->kick or finisher)',
        },
        x: { type: 'number', description: 'WWE movement X (-1..1)' },
        z: { type: 'number', description: 'WWE movement Z (-1..1)' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'agent_goal',
    description:
      'Execute high-level autonomous goals: drive_to_station (road autopilot to any Gaming Hub or x/z), hijack_nearest_car, play_full_turn (Connect 4 / Tic-Tac-Toe with AI auto-reply), combo_attack (WWE auto-approach + combo), or stop_goal.',
    inputSchema: {
      type: 'object',
      required: ['goal'],
      properties: {
        goal: {
          type: 'string',
          enum: ['drive_to_station', 'hijack_nearest_car', 'play_full_turn', 'combo_attack', 'stop_goal'],
        },
        stationId: { type: 'string', description: 'Destination hub ID for drive_to_station' },
        x: { type: 'number' },
        z: { type: 'number' },
        maxRange: { type: 'number', description: 'Max search radius in meters for hijack_nearest_car' },
        col: { type: 'number', description: 'Optional Connect 4 column override for play_full_turn' },
        index: { type: 'number', description: 'Optional Tic-Tac-Toe cell override for play_full_turn' },
        sequence: {
          type: 'array',
          items: { type: 'string', enum: ['punch', 'kick', 'finisher'] },
        },
        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'rival_agent',
    description:
      'Multi-agent spectator & AI Rival controller: possess/spawn a named AI Rival car or on-foot fighter in the live 3D city, drive/race against the human player, fight/spar on foot, or switch the 3D viewport camera into Spectator Cam on the AI Rival.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['possess_rival', 'drive_rival', 'rival_action', 'start_race', 'spectate', 'release_rival'],
        },
        rivalId: { type: 'string', description: 'Unique rival ID (defaults to nova-ai)' },
        name: { type: 'string', description: 'Display name on 3D nameplate (e.g. Nova-AI)' },
        mode: { type: 'string', enum: ['car', 'fighter', 'on_foot'] },
        vehicleId: { type: 'string', enum: ['roadster', 'hyper-gt', 'suv-luxury', 'cyber-police'] },
        stationId: { type: 'string', description: 'Finish line hub ID for start_race' },
        targetStationId: { type: 'string', description: 'Destination hub ID for autonomous drive_rival' },
        autodriveToTarget: { type: 'boolean' },
        target: { type: 'string', enum: ['rival', 'player'], description: 'Camera target for spectate' },
        move: { type: 'string', enum: ['walk', 'sprint', 'punch', 'kick', 'taunt', 'follow_player', 'stop'] },
        throttle: { type: 'number' },
        steer: { type: 'number' },
        x: { type: 'number' },
        z: { type: 'number' },
        durationMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
];

async function bridgeGet(extra = '') {
  const res = await fetch(`${BASE_URL}/api/mcp-bridge?role=agent${extra}`);
  if (!res.ok) throw new Error(`Bridge GET failed: ${res.status}`);
  return res.json();
}

async function bridgeCommand(type, payload = {}) {
  const res = await fetch(`${BASE_URL}/api/mcp-bridge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'agent', type, payload }),
  });
  if (!res.ok) throw new Error(`Bridge POST failed: ${res.status}`);
  const { id } = await res.json();

  // Wait up to 3.2s for browser ack (covers 620ms AI turn replies in play_full_turn)
  const deadline = Date.now() + 3200;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 140));
    const poll = await bridgeGet(`&cmdId=${encodeURIComponent(id)}`);
    if (poll.commandResult) {
      return { ack: poll.commandResult, state: poll.state, screenshotBase64: poll.screenshotBase64 };
    }
  }
  const latest = await bridgeGet();
  return { ack: { ok: latest.connected, message: latest.connected ? 'Queued' : 'No active browser tab connected' }, ...latest };
}

function buildAsciiRadar(state) {
  const w = state?.world;
  if (!w) return '(World state unavailable — open IRAYA 3D in a browser tab at ' + BASE_URL + ')';

  const px = w.isDriving && w.carPosition ? w.carPosition.x : w.playerPosition.x;
  const pz = w.isDriving && w.carPosition ? w.carPosition.z : w.playerPosition.z;
  const rows = 15;
  const cols = 31;
  const span = 160; // 160m x 160m radar window around player
  const grid = Array.from({ length: rows }, () => Array(cols).fill('.'));

  const plot = (wx, wz, ch) => {
    const c = Math.round(((wx - px) / span + 0.5) * (cols - 1));
    const r = Math.round(((wz - pz) / span + 0.5) * (rows - 1));
    if (r >= 0 && r < rows && c >= 0 && c < cols) grid[r][c] = ch;
  };

  for (const s of w.stations || []) plot(s.x, s.z, 'H');
  for (const tv of w.trafficVehicles || []) plot(tv.x, tv.z, 'T');
  for (const rv of w.rivals || []) plot(rv.x, rv.z, 'R');
  if (w.activeRace) plot(w.activeRace.finishX, w.activeRace.finishZ, '*');
  plot(px, pz, w.isDriving ? 'C' : '@');

  const raceLine = w.activeRace
    ? `\nRace -> ${w.activeRace.stationTitle}: Player ${w.activeRace.playerDistM}m | ${w.activeRace.rivalName} ${w.activeRace.rivalDistM}m | Winner=${w.activeRace.winner ?? 'in-progress'}`
    : '';

  return [
    `IRAYA 3D Radar (Center=${w.isDriving ? 'Car C' : 'Player @'} at X=${px}, Z=${pz} | H=Hub, T=Traffic, R=AI Rival, *=Race Finish):${raceLine}`,
    ...grid.map((row) => row.join('')),
  ].join('\n');
}

async function handleToolCall(name, args = {}) {
  if (name === 'get_world_state') {
    const data = await bridgeGet();
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
  }

  if (name === 'visualize_world') {
    await bridgeCommand('capture_view', {});
    await new Promise((r) => setTimeout(r, 250));
    const data = await bridgeGet();
    const content = [{ type: 'text', text: buildAsciiRadar(data.state) + '\n\n' + JSON.stringify(data.state, null, 2) }];
    if (data.screenshotBase64) {
      content.push({
        type: 'image',
        data: data.screenshotBase64,
        mimeType: 'image/jpeg',
      });
    }
    return { content };
  }

  const res = await bridgeCommand(name, args);
  return {
    content: [{ type: 'text', text: JSON.stringify({ result: res.ack, state: res.state }, null, 2) }],
  };
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === 'notifications/initialized') return;

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'iraya-3d-mcp', version: '1.0.0' },
        },
      });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments);
      send({ jsonrpc: '2.0', id, result });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: String(err) }] },
      });
    }
  }
});
