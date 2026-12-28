export interface Identity { name: string; image: string; colors: [string, string] }

export const identities: readonly Identity[] = [
  { name: 'Beasts', image: 'beasts.png', colors: ['#d9482b', '#ffffff'] },
  { name: 'Mavericks', image: 'mavericks.png', colors: ['#1c62c9', '#ffffff'] },
  { name: 'Bills', image: 'bills.png', colors: ['#1f8f52', '#ffffff'] },
  { name: 'Demons', image: 'demons.png', colors: ['#b5122b', '#ffffff'] },
  { name: 'Bisons', image: 'bisons.png', colors: ['#a05c26', '#ffffff'] },
  { name: 'Camels', image: 'camels.png', colors: ['#c98a1b', '#ffffff'] },
  { name: 'Black Panthers', image: 'panthers.png', colors: ['#6f47d6', '#ffffff'] },
  { name: 'Black Widows', image: 'widows.png', colors: ['#d6246e', '#ffffff'] },
  { name: 'Blue Birds', image: 'birds.png', colors: ['#1f95d6', '#ffffff'] },
  { name: 'Owls', image: 'owls.png', colors: ['#4f54bd', '#ffffff'] },
];
