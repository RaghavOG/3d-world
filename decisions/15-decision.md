# Decision 15: Post-Dismount Locomotion Restoration, Grounding Physics & Smooth Avatar Locomotion

## Context
When players exited the sports car (`toggleDriveMode(false)`), the avatar walking animation malfunctioned:
1. **Limb Locomotion Freezing & Rigid Gliding:**
   - When moving on foot after dropping out of the car, the avatar's arms and legs remained frozen or locked in a static leaping pose (`rotation.x = -1.4`) while the body translated across the ground, appearing as a stiff glide rather than a walking gait.
2. **Ground Detection Failure & Vertical Height Offsets:**
   - Rapier 3D ground detection in `PlayerPhysics.ts` relied on an overly narrow ceiling (`pos.y <= 1.05m` and `Math.abs(linvel.y) < 0.25`).
   - When dismounting, vehicle elevation offset left the avatar slightly above ground level ($y \approx 0.35\text{m}$), placing the capsule center at $y \approx 1.25\text{m}$.
   - Because `pos.y > 1.05m`, `isGrounded` remained permanently `false`.
   - In `LoungeWorld.ts`, `!isGrounded` was passed as `isJumping` to `avatar.update()`.
   - In `VoxelAvatar.ts`, `if (isJumping)` ran *after* `if (isMoving)`, completely overwriting the sinusoidal arm/leg oscillations and locking the limbs in an airtime jump pose.
   - Walking onto sidewalks ($y \approx 0.15 - 0.25\text{m}$) also pushed `pos.y` beyond $1.05\text{m}$, spuriously triggering the jump pose while running on foot.
3. **Residual Transform & Discontinuity from Sitting Pose:**
   - `setSittingPose(false)` did not reset `walkTime`, causing a sudden phase leap upon moving.
   - Limb rotations and offsets were not cleanly re-zeroed, and the avatar was not aligned with the player/vehicle heading upon exit.
   - Angle interpolation using simple `MathUtils.lerp` caused occasional 360-degree snap spins when crossing $\pm \pi$.

## Decisions Made
1. **Comprehensive Post-Dismount Reset in `VoxelAvatar.ts`:**
   - In `setSittingPose(false)`, explicitly re-zero all limb rotations (`leftLegGroup`, `rightLegGroup`, `leftArmGroup`, `rightArmGroup`), reset torso and head positions (`0.85`, `1.48`), clear combat animation states (`isHitStunned`, `isPunching`, `isKicking`, `isGuarding`, `isExecutingFinisher`), and reset `walkTime = 0`.
2. **Robust Multi-Elevation Ground Detection in `PlayerPhysics.ts`:**
   - Expanded grounded tolerance to accommodate road beds, curbs, and elevated sidewalks: `this.isGrounded = Math.abs(linvel.y) < 0.6 && pos.y <= 1.45;`.
   - Added `this.isGrounded = true;` to `setPosition()` so that teleporting or dismounting instantly establishes stable grounding.
3. **Locomotion Hierarchy and Smooth Jump Transition in `VoxelAvatar.ts`:**
   - Restructured standard locomotion into a mutually exclusive hierarchy:
     - `if (isJumping)`: dynamically interpolates limbs toward airborne leap pose via `lerp(..., delta * 12)`.
     - `else if (isMoving)`: calculates sinusoidal swinging angles for legs ($15\text{Hz}$ sprint, $9.5\text{Hz}$ walk) and alternating arms with vertical head bobbing.
     - `else`: gently returns limbs to neutral while applying procedural breathing idle oscillation.
   - Prevents jump airtime pose from freezing or overwriting active ground walking locomotion.
4. **Clean Dismount Alignment in `LoungeWorld.ts`:**
   - Snapped exit position to ground surface: `exitPos.y = 0;`.
   - Synchronized avatar rotation with vehicle yaw upon exit (`avatar.group.rotation.set(0, carYaw, 0)`).
   - Zeroed out residual input states (`keys` and `virtualJoystick`) upon dismount to prevent unintended drift.
   - Replaced naive `lerp` on rotation angles with shortest-arc angular difference interpolation (`angleDiff` wrapped to $[-\pi, \pi]$), eliminating 360-degree snap spins.
