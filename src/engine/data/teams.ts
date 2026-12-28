export interface Identity { name: string; image: string; colors: [string, string] }

export const identities: readonly Identity[] = [
  { name: 'Beasts', image: 'beasts.png', colors: ['#7a1f2b', '#f3d9a4'] },
  { name: 'Mavericks', image: 'mavericks.png', colors: ['#1d4e89', '#f4e3c1'] },
  { name: 'Bills', image: 'bills.png', colors: ['#3b5f41', '#f2cf63'] },
  { name: 'Demons', image: 'demons.png', colors: ['#b3261e', '#17202c'] },
  { name: 'Bisons', image: 'bisons.png', colors: ['#6b4326', '#f0dcc0'] },
  { name: 'Camels', image: 'camels.png', colors: ['#c79a4b', '#3a2414'] },
  { name: 'Black Panthers', image: 'panthers.png', colors: ['#20222b', '#b9a2ea'] },
  { name: 'Black Widows', image: 'widows.png', colors: ['#2a1218', '#e8545a'] },
  { name: 'Blue Birds', image: 'birds.png', colors: ['#2f74b5', '#ffffff'] },
  { name: 'Owls', image: 'owls.png', colors: ['#4a4e69', '#f5d491'] },
];
