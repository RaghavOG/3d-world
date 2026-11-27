# Claude Rules & Project Conventions — OmniPlay 3D

## TypeScript & Code Quality
- Strict type safety with zero implicit `any`.
- Keep Three.js resource creation (Geometries, Materials) cached and reuse them across chunk boundaries.
- Dispose of geometries, materials, and textures in `destroy()` to prevent WebGL context memory leaks.

## 3D & World Streaming
- Keep chunk dimensions modular (80m × 80m).
- Static scenery must register lightweight colliders in `CollisionSystem.ts`.
- Character models face `+Z`. Never use standard Three.js `lookAt` for humanoid character combat facing.

## Security & Repository Cleanliness
- Never commit reference clones or third-party test folders (e.g., `dhaniverse-main/`).
- Keep `.env.local` untracked; provide `.env.example`.
