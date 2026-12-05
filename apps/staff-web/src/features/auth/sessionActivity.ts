let lastActivityAt = Date.now();

if (typeof window !== "undefined") {
  const recordActivity = () => {
    lastActivityAt = Date.now();
  };
  for (const event of [
    "pointerdown",
    "pointermove",
    "keydown",
    "scroll",
    "touchstart",
  ]) {
    window.addEventListener(event, recordActivity, { passive: true });
  }
}

const SESSION_ACTIVE_WINDOW_MS = 60_000;

export function getSessionActivity() {
  return Date.now() - lastActivityAt < SESSION_ACTIVE_WINDOW_MS
    ? "ACTIVE"
    : "PASSIVE";
}

export function watchSessionIdle(onIdle: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  let hasExpired = false;
  const check = () => {
    clearTimeout(timer);
    if (hasExpired) return;
    const remaining = 30 * 60_000 - (Date.now() - lastActivityAt);
    if (remaining <= 0) {
      hasExpired = true;
      onIdle();
    } else timer = setTimeout(check, remaining);
  };
  document.addEventListener("visibilitychange", check);
  check();
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", check);
  };
}
