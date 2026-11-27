# Decision 14: Mobile-First Responsive HUD Architecture, Dynamic Portrait Framing & On-Screen Touch Gamepad

## Context
Mobile testing (and portrait viewport testing) revealed severe layout breakdown and overlapping UI:
1. **Header Clutter & Overlapping Action Banners:**
   - On small screens ($360\text{px} - 420\text{px}$), the top header `OMNIPLAY 3D` navbar collided with `City Map [M]`, `Drive Car [F]`, `Sound` controls, and the `CityMinimap` radar and clock.
   - When near the sports car on foot, the cyan "Enter & Drive Sports Car [F]" banner sat at `top-20`, rendering directly on top of the Quick Controls and obscuring the top bar into an unreadable mess.
2. **Missing Mobile Touch Gamepad:**
   - Detection of mobile was restricted to `'ontouchstart' in window`, failing under responsive devtools and devices without explicit touch start listeners.
   - Players lacked driving controls on mobile (Gas, Brake/Reverse, Drift, Autodrive, Reset, Exit) and jump controls on foot.
3. **Camera Portrait Clipping:**
   - Fixed vertical FOV of $65^\circ$ caused the horizontal field of view to compress down to $35^\circ$ on tall portrait screens (aspect ratio $< 1.0$), making character models appear gigantic and cropping out the vehicle and city scenery.

## Decisions Made
1. **Dynamic Portrait Aspect Ratio FOV Compensation (`LoungeWorld.ts`):**
   - Updated `onResize` in `LoungeWorld.ts`: When `aspect < 1.0`, vertical FOV dynamically scales via $\text{FOV} = \min(84^\circ, \max(65^\circ, 65^\circ / \max(0.65, \text{aspect})))$, maintaining comfortable horizontal peripheral vision and framing the avatar and vehicle with cinematic AAA balance in portrait mode.
2. **De-Cluttered Responsive Header Hierarchy (`Navbar.tsx` & `WorldCanvas.tsx`):**
   - In `Navbar.tsx`: Added responsive compact padding (`px-2.5 py-2`), truncated game titles with overflow protection, and standardized icon sizes.
   - In `WorldCanvas.tsx`:
     - Replaced text-heavy desktop quick controls at `top-20` on mobile with a compact icon-only action group docked at `top-14 left-2.5` (`Map` icon + `Sound` toggle icon).
     - Relocated the mobile "Drive Car" action prompt from `top-20` down to the lower right action zone (`bottom-20 right-4`), giving the right thumb a natural one-tap entrance button and completely eliminating the top header overlap.
3. **Dual-Zone Mobile Touch Gamepad (`VirtualJoystick.tsx` & `WorldCanvas.tsx`):**
   - Upgraded `VirtualJoystick.tsx` to Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`) with pointer capture, ensuring universal support across physical touchscreens and desktop responsive previews.
   - Added on-screen touch driving panel:
     - Upper car utility row: `Auto` (toggles Autodrive [C]), `Reset` (resets car to nearest road [R]), `Exit` (exits vehicle [F]).
     - Lower driving pedals: Dedicated `GAS` accelerator pedal, `Brake/Reverse` pedal, and `Drift` handbrake button.
   - Added on-foot touch panel: `JUMP` button and contextual `Drive Car` / `Enter Game` buttons.
4. **Scalable Percentage Minimap (`CityMinimap.tsx`):**
   - Switched radar building pins, road grids, and player arrow to responsive percentage coordinates ($0\text{–}100\%$) across the $220\text{m}$ city span.
   - Sized the radar to `w-[92px] h-[92px]` on mobile screens and `w-[120px] h-[120px]` on desktop, keeping it non-intrusive.
