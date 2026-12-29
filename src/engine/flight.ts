import type { Stadium } from './types';

/** Angles are in degrees. Spray runs from -45 (left-field line) to 45 (right-field line). Speed is in miles an hour. */
export interface Launch { exitVelocity: number; launchAngle: number; spray: number }
/** Feet from home plate: `x` toward right field, `y` up, `z` toward center. `t` is seconds. */
export interface Spot { x: number; y: number; z: number; t: number }
export interface Flight { path: Spot[]; distance: number; height: number; time: number; angle: number }

const MPH = 1.46667; // feet per second
const G = 32.174;
const RADIUS = 1.45 / 12;
const WEIGHT = 5.125 / 16; // pounds
const AIR = 0.0744; // pounds per cubic foot at sea level, 73 degrees
// Set so that two measured homers miss by about the same amount in opposite directions: 107.3 mph at 26.1 degrees went 470 feet, and 108.6 at 30 went 406.
const DRAG = 0.385;
const CONTACT = 3; // feet off the ground
const STEP = 0.01;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Flies a ball with gravity, drag and spin, following the approach in Alan Nathan's trajectory calculator.
 * Backspin holds it up, and sidespin bends pulled balls toward the line.
 */
export function fly({ exitVelocity, launchAngle, spray }: Launch, elevation = 0): Flight {
  const speed = exitVelocity * MPH;
  const [up, out] = [rad(launchAngle), rad(spray)];
  let [vx, vy, vz] = [speed * Math.cos(up) * Math.sin(out), speed * Math.sin(up), speed * Math.cos(up) * Math.cos(out)];
  let [x, y, z, t] = [0, CONTACT, 0, 0];
  const backspin = (1900 * 2 * Math.PI) / 60;
  const sidespin = ((spray * 14) * 2 * Math.PI) / 60;
  // The spin axis: level and square to the flight for backspin, upright for sidespin.
  const [wx, wy, wz] = [-backspin * Math.cos(out), sidespin, backspin * Math.sin(out)];
  const spin = Math.hypot(wx, wy, wz);
  const k = (AIR * Math.exp(-elevation / 27700) * Math.PI * RADIUS ** 2) / (2 * WEIGHT);
  const path: Spot[] = [{ x, y, z, t }];
  let height = y;
  for (let i = 1; y > 0 && i < 1500; i++) {
    const v = Math.hypot(vx, vy, vz);
    const ratio = (RADIUS * spin) / v;
    const lift = ratio / (0.4 + 2.32 * ratio);
    const drag = k * DRAG * v;
    const magnus = (k * lift * v) / spin;
    vx += (-drag * vx + magnus * (wy * vz - wz * vy)) * STEP;
    const ay = -drag * vy + magnus * (wz * vx - wx * vz) - G;
    vz += (-drag * vz + magnus * (wx * vy - wy * vx)) * STEP;
    vy += ay * STEP;
    x += vx * STEP; y += vy * STEP; z += vz * STEP; t += STEP;
    height = Math.max(height, y);
    if (i % 4 === 0 || y <= 0) path.push({ x, y: Math.max(0, y), z, t });
  }
  return { path, distance: Math.hypot(x, z), height, time: t, angle: (Math.atan2(x, z) * 180) / Math.PI };
}

/** The outfield wall as points from the left-field pole to the right-field pole, with its height at each one. */
export function wall({ dimensions: d, walls: h }: Stadium): { x: number; z: number; height: number; angle: number; distance: number }[] {
  const feet = [d.left, d.leftCenter, d.center, d.rightCenter, d.right];
  const tall = [h.left, h.leftCenter, h.center, h.rightCenter, h.right];
  const marks = feet.map((r, i) => { const a = rad(-45 + i * 22.5); return { x: r * Math.sin(a), z: r * Math.cos(a) }; });
  const points = [];
  for (let i = 0; i < 4; i++) {
    const [p0, p1, p2, p3] = [marks[Math.max(0, i - 1)]!, marks[i]!, marks[i + 1]!, marks[Math.min(4, i + 2)]!];
    for (let s = 0; s < 14 + (i === 3 ? 1 : 0); s++) {
      const u = s / 14;
      // The same smooth curve that the flat park drawings use.
      const at = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u ** 3);
      const [x, z] = [at(p0.x, p1.x, p2.x, p3.x), at(p0.z, p1.z, p2.z, p3.z)];
      points.push({ x, z, height: tall[u < 0.5 ? i : i + 1]!, angle: (Math.atan2(x, z) * 180) / Math.PI, distance: Math.hypot(x, z) });
    }
  }
  return points;
}

/** Where the ball crosses the wall, and how far over the top it is. `null` if it never gets there in fair ground. */
export function crossing(flight: Flight, stadium: Stadium): { distance: number; height: number; over: number; index: number } | null {
  const fence = wall(stadium);
  for (let i = 1; i < flight.path.length; i++) {
    const { x, y, z } = flight.path[i]!;
    const angle = (Math.atan2(x, z) * 180) / Math.PI;
    if (Math.abs(angle) >= 45) return null;
    const j = fence.findIndex((p) => p.angle >= angle);
    if (j < 1) continue;
    const [a, b] = [fence[j - 1]!, fence[j]!];
    const u = (angle - a.angle) / (b.angle - a.angle);
    const distance = a.distance + (b.distance - a.distance) * u;
    if (Math.hypot(x, z) >= distance) return { distance, height: a.height, over: y - a.height, index: i };
  }
  return null;
}
