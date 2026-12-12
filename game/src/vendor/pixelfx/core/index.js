// Barrel for the vendored pixelfx subset (see ../../THIRD-PARTY-NOTICES.md).
// Only the modules Emberfall actually vendors are re-exported; the upstream
// index also re-exports actor/rig/act/font/scene/chain/particles/shapes,
// none of which are copied here. READY is a pose constant from upstream
// poses.js used only inside chain-lightning's `act` metadata (never played
// by this game), so a plain object stands in for it.
export * from "./math.js";
export * from "./color.js";
export {
  Particles, Bits, Lights, Blazes, P, PF, B, GRAVITY,
  FIRE_RAMP, SMOKE_RAMP, sparkle, flare, band, crystal,
} from "./sim.js";
export { Painter } from "./painter.js";
export { createFrame, clearFrame, createFx, composite, painterFor, resolveOptions } from "./fx.js";
export const READY = {};
