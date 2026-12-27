const HOUR_MS = 60 * 60 * 1_000;

/** P1: a photo is gone by this age, and a scan that never became a prescription goes at it. */
export const RETENTION_MS = 24 * HOUR_MS;

/**
 * The age at which the cleanup deletes a photo. It runs every hour (vercel.json),
 * so the file is gone within 24 hours, even if one run fails.
 */
export const PHOTO_DUE_MS = 22 * HOUR_MS;

export const isPastRetention = (createdAt: string, now: number = Date.now()): boolean =>
  now - Date.parse(createdAt) >= RETENTION_MS;

/** Not shown once a day old, even if the cleanup has yet to delete the file. */
export const isPhotoGone = (page: { imageUrl: string | null; createdAt: string }, now?: number): boolean =>
  page.imageUrl === null || isPastRetention(page.createdAt, now);
