// jsdom gaps only (not app behaviour): Recharts' ResponsiveContainer needs ResizeObserver.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
// jsdom has no canvas: getContext returns null, exactly like a browser that blocks canvas,
// which is the case the app must survive. Silence jsdom's "not implemented" console noise.
// (Guarded: Node-environment files such as src/lib/sw.test.ts have no DOM at all.)
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];
}
