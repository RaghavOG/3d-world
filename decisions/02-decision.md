# Decision 02: Full-Stack Architecture — Next.js, Database Layer & Engineering Stack

- **Date:** 2026-11-27
- **Status:** Accepted
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Objectives

To deliver a scalable, production-ready, and feature-rich 3D Real-World Games Lounge deployable to Vercel, the stack must support:
1. **Instant 3D WebGL Rendering**: Zero-asset procedural meshes at 60–120 FPS.
2. **Modern Full-Stack Framework**: Next.js App Router for server-rendered landing shell, client-side WebGL canvas isolation, and edge API routes.
3. **Database & Persistence**: Player profiles, game statistics, ELO ratings, global leaderboards, and save/resume state.
4. **Offline-First PWA**: Fully functional offline gameplay via Service Worker, syncing scores with the cloud database when online.
5. **Phase-Driven Rollout**: Scaffolding the simplest, high-polish games first before tackling complex multi-body physics games (like 8-Ball Pool).

---

## 2. The Comprehensive Engineering Tech Stack

```
┌────────────────────────────────────────────────────────────────────────┐
│                          NEXT.JS 15 (APP ROUTER)                       │
├────────────────────────────────────────────────────────────────────────┤
│  Frontend Layer (React 19, Tailwind CSS, Lucide Icons, Framer Motion) │
│  - Glassmorphic UI HUD (Blur filters, CSS GPU hardware compositing)    │
│  - Unified Input Bridge (PointerEvents, Touch, Virtual Joysticks)      │
├────────────────────────────────────────────────────────────────────────┤
│  3D Canvas & Engine Core (Three.js + WebGL 2.0)                        │
│  - Procedural BufferGeometry Engine (0 External 3D Downloads)          │
│  - THREE.InstancedMesh Batching (Max 40 draw calls per scene)          │
│  - Dynamic Resolution & DPI Governor (Capped at 2.0 for 60 FPS mobile) │
│  - Zero-Allocation Tick Loop (Reusable Vectors, No GC stutter)         │
├────────────────────────────────────────────────────────────────────────┤
│  Procedural Audio Engine (Web Audio API)                               │
│  - ZzFX Synthesizer & Custom Oscillator Envelopes                      │
│  - Instant tactile audio feedback with 0 external sound files          │
├────────────────────────────────────────────────────────────────────────┤
│  PWA & Offline Synchronization Layer                                   │
│  - Custom Service Worker (Cache-first for static assets)               │
│  - IndexedDB / LocalStorage for immediate offline score caching        │
│  - Background Sync: Flushes cached scores to database when back online │
├────────────────────────────────────────────────────────────────────────┤
│  Backend, API & Database Layer                                         │
│  - Next.js Server Actions & Edge API Routes                            │
│  - Database: PostgreSQL (Neon / Supabase) via Prisma ORM               │
│    (With MongoDB Atlas support as a pluggable alternative)             │
│  - Tables: Users, Scores, GameSessions, Leaderboards, Achievements     │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema Blueprint (PostgreSQL via Prisma ORM)

```prisma
model User {
  id            String         @id @default(cuid())
  username      String         @unique
  avatarUrl     String?
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  scores        Score[]
  sessions      GameSession[]
  stats         UserGameStat[]
}

model Score {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  gameId      String   // e.g. "tictactoe-3d", "mini-golf", "bowling"
  score       Int
  metaData    Json?    // Game-specific details (turns, accuracy, streak)
  createdAt   DateTime @default(now())

  @@index([gameId, score(sort: Desc)])
}

model UserGameStat {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  gameId      String
  matchesWon  Int      @default(0)
  matchesLost Int      @default(0)
  highScore   Int      @default(0)
  bestStreak  Int      @default(0)

  @@unique([userId, gameId])
}

model GameSession {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  gameId      String
  gameState   Json     // Serialized board state for resume capability
  isComplete  Boolean  @default(false)
  updatedAt   DateTime @updatedAt
}
```

---

## 4. Why PostgreSQL with Prisma ORM?

1. **Relational Leaderboard Indexing:** Fast B-tree queries (`@@index([gameId, score(sort: Desc)])`) allow sub-5ms global rank lookups across millions of entries.
2. **Serverless Connection Pooling:** Fully compatible with Vercel Edge / Serverless functions via Neon Serverless Postgres or Supabase Connection Pooler (`pgbouncer`).
3. **Flexible JSON Columns (`Json` type):** Allows game-specific states (e.g. board positions, bowling pin states) without altering database tables.
4. **MongoDB Pluggability:** If MongoDB Atlas is preferred, Prisma provides a seamless 1-line configuration switch with identical schema models.
