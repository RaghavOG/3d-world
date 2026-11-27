# Phase 04: 3D Roaming World, Virtual Lounge Hub & Station Proximity System

- **Status:** In Progress
- **Milestone:** 3D World Environment, Player Movement Controller, Game Station Pods & Seamless Transitions

---

## 1. Objectives

1. Replace the single-game viewport with an **expansive 3D Virtual Lounge World**.
2. Build the **Player Roaming Controller** (WASD / Keyboard + Mouse for desktop, Virtual Joystick for mobile).
3. Place **10 Procedural Game Stations** in themed lounge zones with floating 3D labels.
4. Implement **Proximity Detection**: Walking near a station triggers `[ PRESS E OR TAP TO PLAY ]`.
5. Implement **Fast-Travel Teleportation**: 1-click smooth camera fly-to any game station.
6. Seamlessly transition between **Lounge Roaming Mode** and **Active Game Mode** (launching 3D Tic-Tac-Toe or future games).

---

## 2. 3D World Layout Specification

```
┌────────────────────────────────────────────────────────────────────────┐
│                        3D VIRTUAL LOUNGE WORLD                         │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│   [ ZONE A: TABLETOP ]        [ CENTRAL ROTUNDA ]    [ ZONE B: ARCADE] │
│   - Station 1: 3D Tic-Tac-Toe   Holographic Monument - Station 4: Stacker│
│   - Station 2: 3D Connect 4    & Ambient Skylight   - Station 5: Hockey │
│   - Station 3: 3D Chess                                                │
│                                                                        │
│   [ ZONE C: SPORTS & ALLEY ]   [ ZONE D: BAR & TARGET ]                │
│   - Station 6: Ten-Pin Bowling - Station 8: Darts 501                  │
│   - Station 7: 3D Mini Golf    - Station 9: Basketball Shootout        │
│                                - Station 10: 8-Ball Pool Table         │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Interaction Flow

1. **Player Roams**: Walking around the 3D lounge with ambient neon lighting and spatial audio.
2. **Station Approach**: When within 4.5 units of a game station, a glowing proximity ring expands on the floor, and a floating HUD prompt appears.
3. **Game Launch**: Pressing `E` (Desktop) or tapping `[ PLAY ]` (Mobile) smoothly pans the camera down to the table and activates the playable 3D game overlay.
4. **Exit Back to World**: An `[ EXIT TO LOUNGE ]` button pans the camera back to roaming mode, allowing the player to explore other games.
