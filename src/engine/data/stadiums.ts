import type { Stadium } from '../types';

export const stadiums: readonly Stadium[] = [
  { name: 'Angel Stadium', image: 'AngelStadium.jpg', factors: { hr: 1.1, triple: 0.8, double: 0.9, single: 1 }, dimensions: { left: 330, leftCenter: 387, center: 396, rightCenter: 370, right: 330 } },
  { name: 'Busch Stadium', image: 'BuschStadium.jpg', factors: { hr: 0.9, triple: 1, double: 1.1, single: 1 }, dimensions: { left: 336, leftCenter: 375, center: 400, rightCenter: 375, right: 335 } },
  { name: 'Camden Yards', image: 'CamdenYards.jpg', factors: { hr: 1.2, triple: 1.1, double: 1.1, single: 1 }, dimensions: { left: 333, leftCenter: 373, center: 400, rightCenter: 373, right: 318 } },
  { name: 'Coors Field', image: 'CoorsField.jpg', factors: { hr: 1.4, triple: 1.5, double: 1.3, single: 1.1 }, dimensions: { left: 347, leftCenter: 390, center: 415, rightCenter: 375, right: 350 } },
  { name: 'Dodger Stadium', image: 'DodgerStadium.jpg', factors: { hr: 0.8, triple: 0.9, double: 0.8, single: 0.95 }, dimensions: { left: 330, leftCenter: 375, center: 395, rightCenter: 375, right: 330 } },
  { name: 'Fenway Park', image: 'FenwayPark.jpg', factors: { hr: 1.1, triple: 0.7, double: 1.4, single: 0.9 }, dimensions: { left: 310, leftCenter: 379, center: 390, rightCenter: 420, right: 302 } },
  { name: 'PNC Park', image: 'PNCPark.jpg', factors: { hr: 0.9, triple: 1.4, double: 1.1, single: 1 }, dimensions: { left: 325, leftCenter: 389, center: 399, rightCenter: 375, right: 320 } },
  { name: 'Nationals Park', image: 'NationalsPark.jpg', factors: { hr: 1, triple: 1, double: 1, single: 1 }, dimensions: { left: 336, leftCenter: 377, center: 402, rightCenter: 370, right: 335 } },
  { name: 'Kauffman Stadium', image: 'KauffmanStadium.jpg', factors: { hr: 0.9, triple: 1.7, double: 1.2, single: 1 }, dimensions: { left: 330, leftCenter: 387, center: 410, rightCenter: 387, right: 330 } },
  { name: 'Daikin Park', image: 'DaikinPark.jpg', factors: { hr: 1.1, triple: 0.9, double: 1.1, single: 0.95 }, dimensions: { left: 315, leftCenter: 362, center: 409, rightCenter: 373, right: 326 } },
  { name: 'Oracle Park', image: 'OraclePark.jpg', factors: { hr: 0.7, triple: 1.8, double: 1.2, single: 1 }, dimensions: { left: 339, leftCenter: 364, center: 391, rightCenter: 421, right: 309 } },
  { name: 'Polo Grounds', image: 'PoloGrounds.jpg', factors: { hr: 0.8, triple: 1.5, double: 1.1, single: 0.9 }, dimensions: { left: 279, leftCenter: 425, center: 483, rightCenter: 425, right: 258 } },
  { name: 'Citizens Bank Park', image: 'CitizensBankPark.jpg', factors: { hr: 1.2, triple: 0.9, double: 1, single: 1 }, dimensions: { left: 329, leftCenter: 374, center: 401, rightCenter: 369, right: 330 } },
  { name: "Sportsman's Park", image: 'SportsmansPark.jpg', factors: { hr: 1, triple: 1.2, double: 1.1, single: 1 }, dimensions: { left: 351, leftCenter: 379, center: 426, rightCenter: 354, right: 310 } },
  { name: 'Wrigley Field', image: 'WrigleyField.jpg', factors: { hr: 1.3, triple: 1.2, double: 1.2, single: 1 }, dimensions: { left: 355, leftCenter: 368, center: 400, rightCenter: 368, right: 353 } },
  { name: 'Yankee Stadium', image: 'YankeeStadium.jpg', factors: { hr: 1.2, triple: 0.8, double: 0.9, single: 1 }, dimensions: { left: 318, leftCenter: 399, center: 408, rightCenter: 385, right: 314 } },
];

export function getStadium(name: string): Stadium {
  const stadium = stadiums.find((s) => s.name === name);
  if (!stadium) throw new Error(`Unknown stadium "${name}"`);
  return stadium;
}
