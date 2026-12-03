// DOM double for interaction/state tests; HTML sinks are deliberately unavailable.
export class Element {
  constructor(tag, doc) {
    this.tagName = tag; this.ownerDocument = doc; this.childNodes = []; this.listeners = new Map();
    this.attributes = new Map(); this.style = {}; this.value = ""; this.text = ""; this.hidden = false;
    this.readyState = 2; this.duration = 6; this.videoWidth = 320; this.videoHeight = 240; this._time = 0; this._src = "";
    this.classList = { add() {}, remove() {} };
  }
  set innerHTML(_value) { throw new Error("HTML sink"); }
  set textContent(value) { this.text = String(value); this.childNodes = []; }
  get textContent() { return this.text + this.childNodes.map(c => c.textContent).join(""); }
  append(...children) { this.childNodes.push(...children); }
  replaceChildren(...children) { this.text = ""; this.childNodes = children; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); if (name === "src") this._src = ""; }
  addEventListener(type, fn, { signal } = {}) {
    if (signal?.aborted) return;
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    signal?.addEventListener("abort", () => this.removeEventListener(type, fn), { once: true });
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  fire(type, fields = {}) { return Promise.all([...(this.listeners.get(type) ?? [])].map(fn => fn({ target: this, preventDefault() {}, ...fields }))); }
  querySelector(selector) {
    if (selector.startsWith("#")) return this.ownerDocument.nodes.get(selector.slice(1));
    return walk(this).find(el => el.tagName === selector) ?? null;
  }
  click() {
    if (this.tagName === "a") {
      if (this.ownerDocument.failDownload) throw new Error("blocked download");
      this.ownerDocument.downloads.push({ href: this.href, name: this.download });
    }
    return this.fire("click");
  }
  pause() { this.paused = true; }
  load() {}
  scrollIntoView() { this.scrolled = true; }
  set currentTime(value) {
    if (this.failSeek) throw new Error("seek failed");
    this._time = value;
    if (this.ownerDocument.autoMedia) queueMicrotask(() => { this.readyState = 2; void this.fire("seeked"); });
  }
  get currentTime() { return this._time; }
  set src(value) {
    this._src = value;
    if (this.ownerDocument.autoMedia) queueMicrotask(() => { this.readyState = 1; void this.fire("loadedmetadata"); });
  }
  get src() { return this._src; }
  get currentSrc() { return this._src; }
  getContext() { return { drawImage() {} }; }
  toDataURL() { return "data:image/jpeg;base64,/9j/4A=="; }
}
export const walk = el => [el, ...el.childNodes.flatMap(walk)];
export function makeDocument() {
  const doc = {
    nodes: new Map(),
    downloads: [],
    autoMedia: false,
    createElement(tag) { return new Element(tag, doc); },
    createTextNode(text) { return { textContent: String(text), tagName: "#text", childNodes: [] }; },
  };
  doc.getElementById = id => {
    if (!doc.nodes.has(id)) { const el = doc.createElement("div"); el.id = id; doc.nodes.set(id, el); }
    return doc.nodes.get(id);
  };
  const root = doc.getElementById("videoEvidence");
  for (const id of ["videoEvidenceInput", "videoEvidenceModel", "videoEvidenceCoverage", "videoEvidenceDetails", "videoEvidenceScore", "videoEvidenceStatus", "downloadVideoReport"]) root.append(doc.getElementById(id));
  doc.getElementById("videoEvidenceDetails").append(doc.createElement("summary"), doc.createElement("tbody"));
  return doc;
}
