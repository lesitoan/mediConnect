export const CHECK_IN_GRACE_MINUTES = 15;
export const CHECK_IN_GRACE_MS = CHECK_IN_GRACE_MINUTES * 60 * 1000;

export function getCheckInDeadline(startsAt: Date): Date {
  return new Date(startsAt.getTime() + CHECK_IN_GRACE_MS);
}

export function isCheckInExpired(startsAt: Date, now: Date): boolean {
  return now.getTime() > startsAt.getTime() + CHECK_IN_GRACE_MS;
}

export function getExpiredCheckInCutoff(now: Date): Date {
  return new Date(now.getTime() - CHECK_IN_GRACE_MS);
}

