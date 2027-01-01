export const MIN_RELEASE_YEAR = 1;

/** The current year. A function, so a server that runs into a new year stays correct. */
export function maxReleaseYear(): number {
  return new Date().getUTCFullYear();
}
