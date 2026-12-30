import type { Stadium } from '../types';

// Wall heights, in feet, are from the Seamheads ballparks database, brought up to date with later changes at Coors Field (2016),
// Angel Stadium (2018) and Camden Yards. Sportsman's Park has its 1929 screen. The Polo Grounds heights are approximate.
// The factors are Baseball Savant's for 2024 to 2026. The Polo Grounds and Sportsman's Park have Seamheads' three-year ones for 1955.
const ORIGINAL: readonly Stadium[] = [
  { name: 'Angel Stadium', factors: { hr: 1, triple: 0.84, double: 0.9, single: 1 }, dimensions: { left: 330, leftCenter: 387, center: 396, rightCenter: 370, right: 330 }, walls: { left: 5, leftCenter: 8, center: 8, rightCenter: 8, right: 5 } },
  { name: 'Busch Stadium', factors: { hr: 0.76, triple: 0.7, double: 1.07, single: 1.07 }, dimensions: { left: 336, leftCenter: 375, center: 400, rightCenter: 375, right: 335 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 8, right: 8 } },
  { name: 'Camden Yards', factors: { hr: 1.09, triple: 1.08, double: 0.99, single: 1.02 }, dimensions: { left: 333, leftCenter: 373, center: 400, rightCenter: 373, right: 318 }, walls: { left: 8, leftCenter: 8, center: 7, rightCenter: 7, right: 21 } },
  { name: 'Coors Field', factors: { hr: 1.08, triple: 2.15, double: 1.23, single: 1.15 }, dimensions: { left: 347, leftCenter: 390, center: 415, rightCenter: 375, right: 350 }, walls: { left: 13, leftCenter: 8, center: 8, rightCenter: 16.5, right: 16.5 }, elevation: 5200 },
  { name: 'Dodger Stadium', factors: { hr: 1.24, triple: 0.65, double: 0.95, single: 0.94 }, dimensions: { left: 330, leftCenter: 375, center: 395, rightCenter: 375, right: 330 }, walls: { left: 4, leftCenter: 8, center: 8, rightCenter: 8, right: 4 } },
  { name: 'Fenway Park', factors: { hr: 0.87, triple: 0.9, double: 1.2, single: 1.05 }, dimensions: { left: 310, leftCenter: 379, center: 390, rightCenter: 420, right: 302 }, walls: { left: 37, leftCenter: 37, center: 17, rightCenter: 5, right: 3 } },
  { name: 'PNC Park', factors: { hr: 0.83, triple: 0.72, double: 1.17, single: 1.03 }, dimensions: { left: 325, leftCenter: 389, center: 399, rightCenter: 375, right: 320 }, walls: { left: 6, leftCenter: 6, center: 10, rightCenter: 21, right: 21 } },
  { name: 'Nationals Park', factors: { hr: 1.05, triple: 0.93, double: 0.99, single: 1.04 }, dimensions: { left: 336, leftCenter: 377, center: 402, rightCenter: 370, right: 335 }, walls: { left: 8, leftCenter: 8, center: 12, rightCenter: 12, right: 12 } },
  { name: 'Kauffman Stadium', factors: { hr: 0.89, triple: 1.64, double: 1.18, single: 1.02 }, dimensions: { left: 330, leftCenter: 387, center: 410, rightCenter: 387, right: 330 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 8, right: 8 } },
  { name: 'Daikin Park', factors: { hr: 1.13, triple: 0.82, double: 0.96, single: 0.97 }, dimensions: { left: 315, leftCenter: 362, center: 409, rightCenter: 373, right: 326 }, walls: { left: 19, leftCenter: 25, center: 9, rightCenter: 10, right: 7 } },
  { name: 'Oracle Park', factors: { hr: 0.79, triple: 1.41, double: 1.04, single: 1.02 }, dimensions: { left: 339, leftCenter: 364, center: 391, rightCenter: 421, right: 309 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 20, right: 24 } },
  { name: 'Polo Grounds', factors: { hr: 1.51, triple: 0.89, double: 0.67, single: 0.98 }, dimensions: { left: 279, leftCenter: 425, center: 483, rightCenter: 425, right: 258 }, walls: { left: 17, leftCenter: 12, center: 12, rightCenter: 12, right: 11 } },
  { name: 'Citizens Bank Park', factors: { hr: 1.14, triple: 1.03, double: 0.99, single: 1.02 }, dimensions: { left: 329, leftCenter: 374, center: 401, rightCenter: 369, right: 330 }, walls: { left: 11, leftCenter: 11, center: 6, rightCenter: 13, right: 13 } },
  { name: "Sportsman's Park", factors: { hr: 1.01, triple: 1.03, double: 1.13, single: 1 }, dimensions: { left: 351, leftCenter: 379, center: 426, rightCenter: 354, right: 310 }, walls: { left: 11.5, leftCenter: 11.5, center: 11.5, rightCenter: 33, right: 33 } },
  { name: 'Wrigley Field', factors: { hr: 1.06, triple: 1.22, double: 0.81, single: 0.98 }, dimensions: { left: 355, leftCenter: 368, center: 400, rightCenter: 368, right: 353 }, walls: { left: 15, leftCenter: 11.5, center: 11.5, rightCenter: 11.5, right: 15 } },
  { name: 'Yankee Stadium', factors: { hr: 1.18, triple: 0.74, double: 0.95, single: 0.92 }, dimensions: { left: 318, leftCenter: 399, center: 408, rightCenter: 385, right: 314 }, walls: { left: 8.5, leftCenter: 8.5, center: 8.5, rightCenter: 8, right: 8 } },
];

// The other big-league parks of 2026. Fences, walls and factors are Baseball Savant's. The factors cover 2024 to 2026,
// or 2025 and 2026 for Sutter Health Park, where the Athletics moved in 2025.
const TODAY: readonly Stadium[] = [
  { name: 'American Family Field', factors: { hr: 1.03, triple: 0.86, double: 0.88, single: 0.97 }, dimensions: { left: 341, leftCenter: 371, center: 399, rightCenter: 377, right: 345 }, walls: { left: 15, leftCenter: 7, center: 7, rightCenter: 7, right: 7 } },
  { name: 'Chase Field', factors: { hr: 0.93, triple: 2.08, double: 1.1, single: 1.03 }, dimensions: { left: 329, leftCenter: 389, center: 406, rightCenter: 389, right: 334 }, walls: { left: 8, leftCenter: 7, center: 24, rightCenter: 7, right: 8 } },
  { name: 'Citi Field', factors: { hr: 1.01, triple: 0.79, double: 0.93, single: 0.96 }, dimensions: { left: 334, leftCenter: 368, center: 407, rightCenter: 372, right: 330 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 8, right: 10 } },
  { name: 'Comerica Park', factors: { hr: 1.02, triple: 1.5, double: 0.93, single: 0.99 }, dimensions: { left: 343, leftCenter: 384, center: 412, rightCenter: 391, right: 327 }, walls: { left: 8, leftCenter: 7, center: 7, rightCenter: 7, right: 9 } },
  { name: 'Globe Life Field', factors: { hr: 0.93, triple: 0.83, double: 0.94, single: 0.95 }, dimensions: { left: 328, leftCenter: 381, center: 406, rightCenter: 373, right: 321 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 6, right: 8 } },
  { name: 'Great American Ball Park', factors: { hr: 1.13, triple: 0.81, double: 0.98, single: 0.95 }, dimensions: { left: 328, leftCenter: 376, center: 404, rightCenter: 368, right: 324 }, walls: { left: 11, leftCenter: 11, center: 8, rightCenter: 8, right: 12 } },
  { name: 'loanDepot park', factors: { hr: 0.87, triple: 1.39, double: 1.03, single: 1.01 }, dimensions: { left: 344, leftCenter: 387, center: 396, rightCenter: 384, right: 335 }, walls: { left: 11, leftCenter: 11, center: 8, rightCenter: 8, right: 11 } },
  { name: 'Petco Park', factors: { hr: 1.05, triple: 0.71, double: 0.86, single: 0.98 }, dimensions: { left: 335, leftCenter: 381, center: 396, rightCenter: 389, right: 322 }, walls: { left: 4, leftCenter: 6, center: 7, rightCenter: 7, right: 10 } },
  { name: 'Progressive Field', factors: { hr: 0.92, triple: 0.63, double: 1.04, single: 1 }, dimensions: { left: 325, leftCenter: 368, center: 400, rightCenter: 375, right: 325 }, walls: { left: 20, leftCenter: 20, center: 8, rightCenter: 8, right: 12 } },
  { name: 'Rate Field', factors: { hr: 0.99, triple: 0.7, double: 0.96, single: 0.99 }, dimensions: { left: 328, leftCenter: 379, center: 400, rightCenter: 380, right: 335 }, walls: { left: 7, leftCenter: 7, center: 7, rightCenter: 7, right: 7 } },
  { name: 'Rogers Centre', factors: { hr: 1.05, triple: 0.68, double: 1.04, single: 1 }, dimensions: { left: 328, leftCenter: 381, center: 400, rightCenter: 373, right: 328 }, walls: { left: 14, leftCenter: 10, center: 8, rightCenter: 11, right: 12 } },
  { name: 'Sutter Health Park', factors: { hr: 1.24, triple: 0.74, double: 1.2, single: 1.05 }, dimensions: { left: 330, leftCenter: 386, center: 401, rightCenter: 375, right: 324 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 5, right: 13 } },
  { name: 'T-Mobile Park', factors: { hr: 0.98, triple: 0.4, double: 0.86, single: 0.91 }, dimensions: { left: 331, leftCenter: 379, center: 401, rightCenter: 382, right: 327 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 8, right: 8 } },
  { name: 'Target Field', factors: { hr: 0.94, triple: 0.94, double: 1.14, single: 1.03 }, dimensions: { left: 338, leftCenter: 382, center: 404, rightCenter: 373, right: 328 }, walls: { left: 8, leftCenter: 8, center: 8, rightCenter: 23, right: 20 } },
  { name: 'Tropicana Field', factors: { hr: 1.04, triple: 0.98, double: 0.97, single: 0.97 }, dimensions: { left: 313, leftCenter: 383, center: 404, rightCenter: 384, right: 320 }, walls: { left: 5, leftCenter: 11, center: 9, rightCenter: 11, right: 9 } },
  { name: 'Truist Park', factors: { hr: 1, triple: 0.85, double: 0.95, single: 1.05 }, dimensions: { left: 335, leftCenter: 386, center: 400, rightCenter: 379, right: 326 }, walls: { left: 5, leftCenter: 8, center: 8, rightCenter: 15, right: 15 } },
];

// Fences and walls as they stood in 1955, and the three-year factors listed for 1955, from the Seamheads ballparks database.
// Where it has no wall height for the gaps, they take the height of the wall beside them.
const CLASSIC: readonly Stadium[] = [
  { name: 'Comiskey Park', factors: { hr: 0.87, triple: 1.27, double: 0.98, single: 1.02 }, dimensions: { left: 352, leftCenter: 365, center: 410, rightCenter: 365, right: 352 }, walls: { left: 12, leftCenter: 12, center: 5, rightCenter: 12, right: 12 } },
  { name: 'Crosley Field', factors: { hr: 1.18, triple: 0.75, double: 1.05, single: 1.02 }, dimensions: { left: 328, leftCenter: 380, center: 387, rightCenter: 383, right: 342 }, walls: { left: 18, leftCenter: 18, center: 18, rightCenter: 10, right: 10 } },
  { name: 'Ebbets Field', factors: { hr: 1.18, triple: 0.97, double: 1.1, single: 0.94 }, dimensions: { left: 348, leftCenter: 368, center: 384, rightCenter: 352, right: 297 }, walls: { left: 10, leftCenter: 10, center: 10, rightCenter: 20, right: 38 } },
  { name: 'Forbes Field', factors: { hr: 0.6, triple: 1.52, double: 1.05, single: 1.04 }, dimensions: { left: 365, leftCenter: 406, center: 435, rightCenter: 408, right: 300 }, walls: { left: 14, leftCenter: 12, center: 12, rightCenter: 12, right: 28 } },
  { name: 'Old Yankee Stadium', factors: { hr: 0.96, triple: 1.27, double: 0.87, single: 0.99 }, dimensions: { left: 301, leftCenter: 451, center: 449, rightCenter: 407, right: 296 }, walls: { left: 4, leftCenter: 4, center: 20, rightCenter: 4, right: 4 } },
  { name: 'Shibe Park', factors: { hr: 0.93, triple: 1.27, double: 1, single: 0.97 }, dimensions: { left: 334, leftCenter: 405, center: 468, rightCenter: 393, right: 329 }, walls: { left: 12, leftCenter: 12, center: 20, rightCenter: 40, right: 40 } },
  { name: 'Tiger Stadium', factors: { hr: 1.16, triple: 0.83, double: 0.95, single: 0.99 }, dimensions: { left: 340, leftCenter: 392, center: 425, rightCenter: 375, right: 325 }, walls: { left: 12, leftCenter: 9, center: 9, rightCenter: 8, right: 8 } },
];

// Seamheads has the fences. The factors come from Retrosheet's logs of the 43 games the Expos played here in 2003 and 2004,
// set against their road games. That's few games, so each one is taken halfway back to average.
const PUERTO_RICO: readonly Stadium[] = [
  { name: 'Hiram Bithorn Stadium', factors: { hr: 1.09, triple: 0.75, double: 0.96, single: 1 }, dimensions: { left: 318, leftCenter: 388, center: 404, rightCenter: 386, right: 318 }, walls: { left: 10, leftCenter: 10, center: 10, rightCenter: 10, right: 10 } },
];

export const stadiums: readonly Stadium[] = [...ORIGINAL, ...TODAY, ...CLASSIC, ...PUERTO_RICO];

const GONE = new Set(['Polo Grounds', "Sportsman's Park", ...CLASSIC.map((s) => s.name)]);
const byName = (a: Stadium, b: Stadium) => a.name.localeCompare(b.name);
export interface ParkGroup { label: string; parks: readonly Stadium[] }
/** The same parks, sorted for choosing from. */
export const PARK_GROUPS: readonly ParkGroup[] = [
  { label: 'Today', parks: [...ORIGINAL, ...TODAY].filter((s) => !GONE.has(s.name)).sort(byName) },
  { label: 'Classic', parks: stadiums.filter((s) => GONE.has(s.name)).sort(byName) },
  { label: 'Puerto Rico', parks: PUERTO_RICO },
];

export function getStadium(name: string): Stadium {
  const stadium = stadiums.find((s) => s.name === name);
  if (!stadium) throw new Error(`Unknown stadium "${name}"`);
  return stadium;
}
