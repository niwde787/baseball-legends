/**
 * Ballpark photos from Wikimedia Commons, loaded from there. All of them are free to use, and most need this credit to
 * stay with them. To swap one, copy `dir` and `file` from its address: .../commons/4/4a/Name.jpg is dir 4/4a, file Name.jpg.
 */
export interface ParkPicture {
  dir: string;
  file: string;
  by: string;
  /** The Creative Commons license, such as by-sa/4.0. Left out when it's in the public domain. */
  license?: string;
  /** What it shows, when it isn't simply the park. */
  shows?: string;
  /** A drawing rather than a photo. */
  print?: boolean;
  /** Too small for Wikimedia to scale to 1280 wide, so the original is used. */
  small?: boolean;
  /** A panorama. Only its middle shows, so it's loaded larger. */
  wide?: boolean;
  /** How far down to crop it, from 0 (its top) to 100 (its bottom). The middle if left out. */
  down?: number;
  /** Shows it slightly larger, to hide the dark edges of an old glass plate. */
  plate?: boolean;
}

export const PARK_PHOTOS: Readonly<Record<string, ParkPicture>> = {
  'Angel Stadium': { dir: '4/4a', file: 'Angelstadiummarch2019.jpg', by: 'CrispyCream27', license: 'by-sa/4.0' },
  'Busch Stadium': { dir: 'f/fb', file: 'Busch_Stadium_2022.jpg', by: 'Lightmetro', license: 'by-sa/4.0' },
  'Camden Yards': { dir: '5/51', file: 'OrioleParkatCamdenYardsSummer2025.jpg', by: 'Aspifi', license: 'by-sa/4.0' },
  'Coors Field': { dir: 'e/e2', file: 'Coors_Field_July_2015.jpg', by: 'Thelastcanadian', license: 'by-sa/4.0' },
  'Dodger Stadium': { dir: '5/50', file: 'Dodger_Stadium_and_Chavez_Ravine_far_view,_Chicago_Cubs_at_Los_Angeles_Dodgers,_(April_12,_2025).jpg', by: 'Spatms', license: 'by-sa/4.0' },
  'Fenway Park': { dir: '4/4f', file: '131023-F-PR861-033_Hanscom_participates_in_World_Series_pregame_events.jpg', by: 'Rick Berry, U.S. Air Force' },
  'PNC Park': { dir: '0/0e', file: 'Pittsburgh_Pirates_park_(Unsplash).jpg', by: 'Joshua Peacock' },
  'Nationals Park': { dir: 'f/f9', file: 'Nationals_Park_8.16.19_-_7.jpg', by: 'APK', license: 'by-sa/4.0' },
  'Kauffman Stadium': { dir: '3/35', file: 'Kauffman2017.jpg', by: 'Chibears85', license: 'by-sa/4.0', small: true },
  'Daikin Park': { dir: '1/10', file: 'Houston,_Texas_(2024)_-_09.jpg', by: 'Another Believer', license: 'by-sa/4.0' },
  'Oracle Park': { dir: '8/8e', file: 'Oracle_Park_2021.jpg', by: 'Chris6d', license: 'by-sa/4.0' },
  'Citizens Bank Park': { dir: 'f/f6', file: 'Citizens_Bank_Park_2021.jpg', by: 'Chris6d', license: 'by-sa/4.0' },
  "Sportsman's Park": { dir: '2/2d', file: "Sportsman's_Park_1946_World_Series-1.jpg", by: 'Gerald Massie, Missouri State Archives', shows: '1946 World Series', small: true },
  'Wrigley Field': { dir: 'c/c9', file: 'Wrigley_Field_in_line_with_sign.jpg', by: 'Sea Cow', license: 'by-sa/4.0' },
  'Yankee Stadium': { dir: 'a/af', file: 'Yankee_Stadium_overhead_2010.jpg', by: 'vtravelled.com', license: 'by/2.0' },
  'American Family Field': { dir: '8/80', file: 'Cleveland_Guardians_vs._Milwaukee_Brewers_August_2024_01_(American_Family_Field).jpg', by: 'Michael Barera', license: 'by-sa/4.0' },
  'Chase Field': { dir: 'a/a2', file: 'Reserve_A-10_Warthogs_Flyover_2023_World_Series_(8099146).jpg', by: 'Tyler J. Bolken, U.S. Air Force', shows: '2023 World Series' },
  'Citi Field': { dir: '0/08', file: 'Citi_Field_Night_Game.jpg', by: 'Chris6d', license: 'by-sa/4.0' },
  'Comerica Park': { dir: '0/06', file: 'Detroit_Tigers_opening_game_at_Comerica_Park,_2007.jpg', by: 'MJCdetroit', license: 'by-sa/3.0', small: true },
  'Globe Life Field': { dir: 'a/a0', file: 'GlobeLifeField2021.jpg', by: 'slgckgc', license: 'by/2.0' },
  'Great American Ball Park': { dir: '4/4a', file: '10Cincinnati_2015_(2).jpg', by: 'Laslovarga', license: 'by-sa/4.0' },
  'loanDepot park': { dir: '5/53', file: 'LOAN_DEPOT_PARK.jpg', by: 'Ven-Lib', license: 'by-sa/4.0', small: true },
  'Petco Park': { dir: '5/55', file: 'Petco_Park_Padres_Game.jpg', by: 'Mds08011', license: 'by/4.0' },
  'Progressive Field': { dir: 'f/f1', file: 'Cleveland_Guardians_vs._New_York_Yankees_on_Oct_17_2024_(54102149292).jpg', by: 'Erik Drost', license: 'by/2.0' },
  'Rate Field': { dir: '5/57', file: 'Chicago,_Illinois,_U.S._(2023)_-_062.jpg', by: 'Another Believer', license: 'by-sa/4.0' },
  'Rogers Centre': { dir: '5/5a', file: 'Toronto_Blue_Jays_Rogers_Centre_-_54616837240.jpg', by: 'Erik Drost', license: 'by/4.0' },
  'Sutter Health Park': { dir: 'e/e6', file: 'Sutter_Health_Park_aerial_view_2023_(Quintin_Soloviev).jpg', by: 'Quintin Soloviev', license: 'by/4.0' },
  'T-Mobile Park': { dir: '1/10', file: 'SafecoFieldTop.jpg', by: 'Cacophony', license: 'by-sa/3.0' },
  'Target Field': { dir: '1/17', file: 'Target_Field,_Minneapolis,_Minnesota_(43167053335).jpg', by: 'Ken Lund', license: 'by-sa/2.0' },
  'Tropicana Field': { dir: '5/5e', file: 'PXL_20220528_205520913.jpg', by: 'Vmartin12', license: 'by-sa/4.0' },
  'Truist Park': { dir: '0/04', file: 'Truist_Park_2025.jpg', by: 'TarheelBornBred' },
  'Comiskey Park': { dir: 'c/cd', file: 'Comiskey_Park,_Chicago.jpg', by: 'Curt Teich & Company', shows: 'Vintage postcard' },
  'Crosley Field': { dir: '6/6e', file: 'Crosley_Field_1969.jpg', by: 'Blake Bolinger', license: 'by/2.0', shows: '1969' },
  'Ebbets Field': { dir: '7/78', file: 'Ebbets1913OpeningDay.jpg', by: 'an unknown photographer', shows: 'Opening day, 1913' },
  'Forbes Field': { dir: 'd/d8', file: 'Forbes_Field_1910s_panorama-3.jpg', by: 'Detroit Publishing Co.', shows: 'The 1910s', plate: true },
  'Old Yankee Stadium': { dir: '5/50', file: 'Yankee_Stadium,_4-3-23_LCCN2014715834.jpg', by: 'Bain News Service', shows: 'April 1923, just before it opened', plate: true },
  'Shibe Park': { dir: '0/0a', file: 'Shibe_Park_1960.jpg', by: 'xnedski', license: 'by-sa/2.0', shows: '1960' },
  'Tiger Stadium': { dir: '1/1d', file: 'Inside_Tiger_Stadium,_Detroit.jpg', by: 'RickDikeman', license: 'by-sa/3.0' },
  'Polo Grounds I (1880–88)': { dir: '7/7b', file: 'The_polo_grounds._New_York_LCCN2003673069.jpg', by: 'New York Lithographing Co.', shows: '1887', print: true, small: true, plate: true, down: 27 },
  'Polo Grounds II (1889–90)': { dir: '3/3f', file: 'Manhattan_Field_&_Harlem_River_-_by_Underhill,_photographer,_New_York_City._LCCN89714320.jpg', by: 'Irving Underhill', shows: '1901, after the Giants had left', plate: true },
  'Polo Grounds III (1891–1911)': { dir: '0/09', file: 'Polo_Grounds_1910.jpg', by: 'an unknown photographer, Library of Congress', shows: 'October 13, 1910', plate: true, wide: true },
  'Polo Grounds IV (1911–22)': { dir: '6/61', file: 'No_Known_Restrictions_Polo_Grounds_during_World_Series_Game,_1913_from_the_Bain_Collection_(LOC)_(434431507).jpg', by: 'Bain Collection, via David Shapinsky', license: 'by-sa/2.0', shows: '1913 World Series' },
  'Polo Grounds IV (1923–63)': { dir: '3/34', file: 'Polo_Grounds_1923.jpg', by: 'Bain News Service', shows: '1923, as the left-field deck went up' },
  'Hiram Bithorn Stadium': { dir: '0/07', file: 'Hiram_Bithorn_Stadium.jpg', by: 'Bryce Edwards', license: 'by/2.0' },
};

const HOST = 'https://thumb.wikimedia.org/wikipedia/commons/thumb';
const ORIGINALS = 'https://upload.wikimedia.org/wikipedia/commons';
export const photoUrl = ({ dir, file, small, wide }: ParkPicture): string => {
  const name = encodeURIComponent(file);
  return small ? `${ORIGINALS}/${dir}/${name}` : `${HOST}/${dir}/${name}/${wide ? 1920 : 1280}px-${name}`;
};
/** The photo's own page, with its full details and license. */
export const photoPage = ({ file }: ParkPicture): string => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`;
export const licenseName = (license: string): string => `CC ${license.replace('/', ' ').toUpperCase()}`;
