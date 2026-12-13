export interface McpToolDoc {
  name: string;
  bridgeType: string;
  category: 'Telemetry' | 'Navigation' | 'Vehicle' | 'Minigames' | 'High-Level Goals' | 'Multi-Agent Rivals';
  summary: string;
  examplePayload: Record<string, unknown>;
}

export const MCP_TOOLS_CATALOG: McpToolDoc[] = [
  {
    name: 'get_world_state',
    bridgeType: 'capture_view',
    category: 'Telemetry',
    summary:
      'Reads live JSON telemetry: player coordinates, speed, autodrive goal, nearby Gaming Hubs, traffic cars, roaming crowd, AI rivals, street race distance, and active minigame boards.',
    examplePayload: {},
  },
  {
    name: 'visualize_world',
    bridgeType: 'capture_view',
    category: 'Telemetry',
    summary:
      'Captures a fresh JPEG frame directly from the live 3D WebGL canvas and builds a 160m tactical ASCII radar map (Hubs, Traffic, AI Rivals, Finish Line).',
    examplePayload: {},
  },
  {
    name: 'agent_goal',
    bridgeType: 'agent_goal',
    category: 'High-Level Goals',
    summary:
      'Autonomous multi-step goals: drive_to_station (road autopilot), hijack_nearest_car, play_full_turn (TTT/Connect 4 + AI reply), combo_attack (WWE), or stop_goal.',
    examplePayload: { goal: 'drive_to_station', stationId: 'wwe-fighters' },
  },
  {
    name: 'rival_agent',
    bridgeType: 'rival_agent',
    category: 'Multi-Agent Rivals',
    summary:
      'Possess/spawn a named AI Rival car or fighter (Nova-AI), race the human player to any hub, spar on foot, or toggle the 3D Spectator Camera onto the AI Rival.',
    examplePayload: { action: 'possess_rival', name: 'Nova-AI', mode: 'car', vehicleId: 'hyper-gt' },
  },
  {
    name: 'move_player',
    bridgeType: 'move_player',
    category: 'Navigation',
    summary: 'Walk, sprint, or jump on foot inside the 3D city using directional flags and hold durationMs.',
    examplePayload: { forward: true, sprint: true, durationMs: 800 },
  },
  {
    name: 'teleport',
    bridgeType: 'teleport',
    category: 'Navigation',
    summary: 'Fast-travel the player (and vehicle if driving) to any Gaming Hub ID, highway, or (x, z) coordinates.',
    examplePayload: { stationId: 'highway' },
  },
  {
    name: 'vehicle_action',
    bridgeType: 'vehicle_action',
    category: 'Vehicle',
    summary: 'Enter or hijack nearby parked/moving road cars, apply manual throttle/steer/handbrake, toggle Pure Pursuit autodrive, or exit.',
    examplePayload: { action: 'enter_or_hijack' },
  },
  {
    name: 'play_minigame',
    bridgeType: 'play_minigame',
    category: 'Minigames',
    summary: 'Launch or exit 3D arenas and execute Tic-Tac-Toe moves, Connect 4 drops, WWE strikes/combos, or play_full_turn.',
    examplePayload: { action: 'launch', gameId: 'connect4-3d' },
  },
  {
    name: 'landmark_service (v2)',
    bridgeType: 'landmark_service',
    category: 'High-Level Goals',
    summary: 'MCP v2 (?shot=0 numbers-only mode): swap any of 7 cars, apply custom paint/underglow, refill nitro EV, heal/espresso boost, or punch/kick dummy citizens.',
    examplePayload: { specId: 'venom-x1', paintHex: 0x06b6d4 },
  },
];

export const MCP_CLIENT_CONFIG_SNIPPET = `{
  "mcpServers": {
    "iraya-3d": {
      "command": "node",
      "args": ["mcp/iraya-mcp.mjs"],
      "env": { "IRAYA_URL": "http://localhost:3001" }
    },
    "iraya-3d-v2": {
      "command": "node",
      "args": ["mcp/iraya-mcp-v2.mjs"],
      "env": { "IRAYA_URL": "https://iraya.raghavsingla.tech" }
    }
  }
}`;
