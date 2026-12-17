/**
 * Stands in an EventSource that plays a script: the events to send once the page has attached its listeners, unless it
 * was closed first. The real EventSource comes back when the story is left.
 */
export const scripted = (events: [string, unknown][]) => () => {
  class Scripted {
    private readonly listeners = new Map<string, ((event: MessageEvent) => void)[]>();
    private readonly timer: ReturnType<typeof setTimeout>;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      this.timer = setTimeout(() => {
        for (const [type, data] of events)
          for (const listener of this.listeners.get(type) ?? [])
            listener(new MessageEvent(type, { data: JSON.stringify(data) }));
      }, 0);
    }
    addEventListener(type: string, listener: (event: MessageEvent) => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    close() {
      clearTimeout(this.timer);
    }
  }
  const real = globalThis.EventSource;
  globalThis.EventSource = Scripted as unknown as typeof EventSource;
  return () => {
    globalThis.EventSource = real;
  };
};
