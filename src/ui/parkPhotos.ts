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
  /** Too small for Wikimedia to scale to 1280 wide, so the original is used. */
  small?: boolean;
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
  'Polo Grounds': { dir: '6/61', file: 'No_Known_Restrictions_Polo_Grounds_during_World_Series_Game,_1913_from_the_Bain_Collection_(LOC)_(434431507).jpg', by: 'Bain Collection, via David Shapinsky', license: 'by-sa/2.0', shows: '1913 World Series' },
  'Citizens Bank Park': { dir: 'f/f6', file: 'Citizens_Bank_Park_2021.jpg', by: 'Chris6d', license: 'by-sa/4.0' },
  "Sportsman's Park": { dir: '2/2d', file: "Sportsman's_Park_1946_World_Series-1.jpg", by: 'Gerald Massie, Missouri State Archives', shows: '1946 World Series', small: true },
  'Wrigley Field': { dir: 'c/c9', file: 'Wrigley_Field_in_line_with_sign.jpg', by: 'Sea Cow', license: 'by-sa/4.0' },
  'Yankee Stadium': { dir: 'a/af', file: 'Yankee_Stadium_overhead_2010.jpg', by: 'vtravelled.com', license: 'by/2.0' },
};

const HOST = 'https://thumb.wikimedia.org/wikipedia/commons/thumb';
const ORIGINALS = 'https://upload.wikimedia.org/wikipedia/commons';
export const photoUrl = ({ dir, file, small }: ParkPicture): string => {
  const name = encodeURIComponent(file);
  return small ? `${ORIGINALS}/${dir}/${name}` : `${HOST}/${dir}/${name}/1280px-${name}`;
};
/** The photo's own page, with its full details and license. */
export const photoPage = ({ file }: ParkPicture): string => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`;
export const licenseName = (license: string): string => `CC ${license.replace('/', ' ').toUpperCase()}`;
