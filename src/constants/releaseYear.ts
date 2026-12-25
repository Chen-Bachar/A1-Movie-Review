/** The year of the oldest surviving film. */
export const MIN_RELEASE_YEAR = 1888;

/** Allows announced movies. A function, so a server that runs into a new year stays correct. */
export function maxReleaseYear(): number {
  return new Date().getUTCFullYear() + 5;
}
