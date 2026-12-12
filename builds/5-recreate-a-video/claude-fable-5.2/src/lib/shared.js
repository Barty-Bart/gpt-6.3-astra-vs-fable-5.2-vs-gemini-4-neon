// Cross-scene shared choreography so neighbouring scenes line up during hand-over crossfades.
import { track, ease } from '../core/util.js';

// Firework rocket head position on screen (normalised x, y-from-top) — used by `f1` (launch from the
// grandstand, camera whip-tilting up) and by `finale` (rocket climbing against the night sky).
export const rocketScreenPos = track([
  [124.0, [0.510, 0.430]], [124.08, [0.520, 0.400], ease.linear], [124.21, [0.505, 0.420], ease.linear], [124.29, [0.515, 0.450], ease.linear],
  [124.42, [0.520, 0.510], ease.linear], [124.50, [0.520, 0.520], ease.linear], [124.58, [0.515, 0.520], ease.linear], [124.71, [0.505, 0.490], ease.linear],
  [124.79, [0.500, 0.460], ease.linear], [124.92, [0.495, 0.440], ease.linear], [125.04, [0.492, 0.440], ease.linear],
]);
export const ROCKET_LAUNCH_T = 124.0;
export const ROCKET_BURST_T = 125.04;
