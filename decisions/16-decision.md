# Decision 16: Own Driving Model on Rapier, Box Colliders From Real Bounds, Host-Authoritative P2P Online Play

## Context
Reported problems: fighters had crude animation and no way to play a friend; only one car with 0-100 km/h in under a second and sticky or unrealistic physics; F entered the car from anywhere; players walked through houses.

## Decisions Made
1. **Keep a single dynamic Rapier body and write the driving model ourselves** (not Rapier's vehicle controller). It gives direct control over feel, and per-car specs are just data. Contact friction is zeroed (Min combine rule) because tyre friction is modelled in code; CCD prevents tunnelling at 200 km/h.
2. **Lateral friction is a capped force, not an exponential spring.** Without the cap, drifts at speed removed ~65 m/s^2 and killed all speed. A counter-steer assist keeps keyboard drifts controllable.
3. **Cars:** one active dynamic body, disabled when not driving; parked cars are static boxes swapped in and out on enter and exit.
4. **Colliders come from the model's real bounding box**, and chunks are rebuilt after Rapier initialises. Stale hard-coded colliders were removed.
5. **Combat uses a keyframed pose system** with declared impact frames, so damage timing matches the animation. Fighters are structured as data (`Fighter`) so the same code serves P1, P2, the AI and the remote player.
6. **Online play is peer-to-peer (WebRTC via PeerJS), host-authoritative.** Works on Vercel because no game server is needed; only the initial handshake uses PeerJS's public broker. The guest never computes damage.

## Known limitations
- No TURN server: some strict networks will fail to connect.
- Buildings are not instanced and some geometry is not disposed on chunk despawn.
