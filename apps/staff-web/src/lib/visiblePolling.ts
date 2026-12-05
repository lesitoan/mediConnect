export function startVisiblePolling(
  load: (signal: AbortSignal, isBackground: boolean) => Promise<void>,
  interval: number,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  let isRefreshing = false;
  const refresh = async (isBackground = true) => {
    if (isRefreshing || controller.signal.aborted) return;
    isRefreshing = true;
    try {
      if (!document.hidden) await load(controller.signal, isBackground);
    } finally {
      isRefreshing = false;
      if (!controller.signal.aborted)
        timer = setTimeout(() => void refresh(), interval);
    }
  };
  const onVisible = () => {
    if (!document.hidden) {
      clearTimeout(timer);
      void refresh();
    }
  };
  timer = setTimeout(() => void refresh(false), 0);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onVisible);
  return () => {
    controller.abort();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onVisible);
  };
}
