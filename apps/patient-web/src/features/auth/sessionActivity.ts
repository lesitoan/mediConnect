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

export function getSessionActivity() {
  return Date.now() - lastActivityAt < 1_000 ? "ACTIVE" : "PASSIVE";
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
