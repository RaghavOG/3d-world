# IRAYA 3D MCP Server

Allows any MCP-compatible AI agent to observe, visualize (live 3D WebGL screenshots + ASCII radar), walk/run, drive/hijack cars, and play mini-games inside a live IRAYA 3D session.

## Run
1. Start IRAYA 3D (`npm run start -- -p 3001` or `npm run dev`) and open it in a browser tab.
2. Point your MCP client to:
```json
{
  "mcpServers": {
    "iraya-3d": {
      "command": "node",
      "args": ["mcp/iraya-mcp.mjs"],
      "env": {
        "IRAYA_URL": "http://localhost:3001"
      }
    }
  }
}
```

## Available Tools
- `get_world_state` — Player position, speed, driving/autodrive state, nearby hubs/cars/NPCs, traffic, citizens, and active mini-game status.
- `visualize_world` — Live JPEG screenshot from the 3D WebGL renderer + ASCII tactical radar map.
- `move_player` — Walk, sprint, or jump in the 3D city.
- `teleport` — Fast-travel to any Gaming Hub (`wwe-fighters`, `tictactoe-3d`, `connect4-3d`, `highway`, etc.) or `(x, z)`.
- `vehicle_action` — Enter/hijack a parked or running road car, drive (`throttle`, `steer`, `handbrake`), toggle autodrive, or exit.
- `play_minigame` — Launch a mini-game, exit back to the city, or execute moves in Tic-Tac-Toe, Connect 4, or WWE Fighters.
