/**
 * Players who have a portrait on the `players` branch. Everyone else gets a drawn badge.
 * When you upload another one as id<number>.webp, add its number here.
 */
export const PORTRAITS: ReadonlySet<number> = new Set([
  5, 10, 11, 12, 14, 15, 19, 23, 29, 31, 33, 34, 37, 38, 42, 43, 44, 45, 51, 53,
  56, 63, 71, 108, 111, 112, 113, 114, 115, 123, 124, 126, 127, 128, 129, 130, 136, 141, 142, 143,
  144, 145, 150, 153, 154, 155, 156, 157, 158, 167, 168, 169, 170, 171, 172, 192, 195, 258, 259, 261,
  262, 264, 268, 272, 273, 274, 275, 276, 277,
]);

/** Ballparks with no photo on the `stadiums` branch yet. */
export const NO_PHOTO: ReadonlySet<string> = new Set(["Sportsman's Park"]);
