/** P1: how long a photo is kept, and a scan that never became a prescription. */
export const PHOTO_RETENTION_MS = 24 * 60 * 60 * 1_000;

export const isPastRetention = (createdAt: string, now: number = Date.now()): boolean =>
  now - Date.parse(createdAt) >= PHOTO_RETENTION_MS;

/** Not shown once a day old, even if the daily cleanup has yet to delete the file. */
export const isPhotoGone = (page: { imageUrl: string | null; createdAt: string }, now?: number): boolean =>
  page.imageUrl === null || isPastRetention(page.createdAt, now);
