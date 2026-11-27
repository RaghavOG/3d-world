# Decision 04: 3D Roaming World, Virtual Lounge Hub & Database Selection

- **Date:** 2026-11-27
- **Status:** Accepted & In Implementation
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & User Requirement

Instead of a traditional 2D flat website, the home page must load as an **immersive 3D Virtual Lounge / Arcade World** where the user can:
1. Roam freely in 3D using **WASD / Keyboard + Mouse** (Desktop) or **On-screen Virtual Joystick / Touch Drag** (Mobile).
2. Discover different **3D Game Stations** physically positioned across themed zones (Tabletop, Arcade, Alley & Sports).
3. Walk up to any station to inspect it and press **[ E ] or Tap [ PLAY ]** to launch that game seamlessly.
4. Fast-travel or teleport to any game station instantly via a quick-dock.
5. Play both **100% offline** (via PWA local caching) and **online** with database synchronization.

---

## 2. Database Selection: PostgreSQL vs. MongoDB

### Recommendation: PostgreSQL (via Prisma ORM / Neon / Supabase)

| Criteria | PostgreSQL (Recommended) | MongoDB (Alternative) |
| :--- | :--- | :--- |
| **Leaderboard Queries** | **Superior**: Indexed B-tree queries (`score DESC`) allow sub-millisecond global & friend ranking lookups. | Good, but requires aggregation pipelines for dense ranking. |
| **Match History & ELO** | **Superior**: Relational consistency across user profiles, match records, and head-to-head stats. | Denormalized nested arrays can bloat over time. |
| **Serverless / Edge** | Native serverless pooling with Neon or Supabase Connection Pooler (`pgbouncer`). | MongoDB Atlas serverless connection driver. |
| **Flexibility** | Native `Json` columns allow arbitrary game-specific save states without schema migrations. | Native BSON documents. |

> **Architecture Decision:**
> We configure the system for **PostgreSQL** by default because gaming leaderboards and rankings are inherently relational. However, our Prisma schema and API endpoints are designed to be 100% pluggable with **MongoDB Atlas** with a single environment variable change (`provider = "mongodb"` in `schema.prisma`).
> 
> In addition, a resilient **Offline Storage Layer (IndexedDB / LocalStorage)** allows seamless offline play. When connection is lost, scores queue locally; when reconnected, a background sync flushes scores to the cloud database.

---

## 3. 3D Roaming World Architecture

- **World Environment (`LoungeWorld.ts`):**
  - Dark reflective polished marble floor with emissive neon borders.
  - Architectural pillars with vertical cyan and amber LED strips.
  - 10 distinct procedural 3D game stations with custom equipment models.
  - 3D Floating holographic labels and proximity rings.
- **Player Movement Controller:**
  - First-person / Third-person hybrid camera with smooth inertia.
  - Dual-input support: Desktop Keyboard WASD + Mobile Virtual Touch Joystick.
  - Proximity detection radius (4.5 units) to trigger game launch prompts.
- **Fast Travel System:**
  - Bottom dock carousel allowing instant smooth camera fly-to teleportation to any game table.
