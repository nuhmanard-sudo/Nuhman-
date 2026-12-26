/** A page of the simplest kind, just enough for real components to be put into it and tapped on. */
type Any = Record<string, any>;
export class El {
  childNodes: El[] = []; parentNode: El | null = null; attrs: Any = {}; hears: Record<string, (e: unknown) => void> = {}; data = '';
  style: Any = { setProperty() {}, removeProperty() {} }; classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; dataset: Any = {};
  namespaceURI = 'http://www.w3.org/1999/xhtml'; scrollLeft = 0; scrollTop = 0; clientWidth = 360; clientHeight = 300;
  constructor(readonly nodeType: number, readonly localName: string) {}
  get tagName() { return this.localName.toUpperCase(); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get parentElement() { return this.parentNode; }
  get nextSibling(): El | null { const l = this.parentNode?.childNodes ?? []; return l[l.indexOf(this) + 1] ?? null; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  insertBefore(n: El, before: El | null) { n.remove(); const i = before ? this.childNodes.indexOf(before) : -1; this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, n); n.parentNode = this; return n; }
  appendChild(n: El) { return this.insertBefore(n, null); }
  removeChild(n: El) { this.childNodes = this.childNodes.filter((x) => x !== n); n.parentNode = null; return n; }
  remove() { this.parentNode?.removeChild(this); }
  contains(n: El | null): boolean { return !!n && (n === this || this.contains(n.parentNode)); }
  setAttribute(k: string, v: unknown) { this.attrs[k] = v; } setAttributeNS(_: string, k: string, v: unknown) { this.attrs[k] = v; }
  removeAttribute(k: string) { delete this.attrs[k]; } getAttribute(k: string) { return this.attrs[k] ?? null; }
  addEventListener(k: string, f: (e: unknown) => void) { this.hears[k] = f; } removeEventListener(k: string) { delete this.hears[k]; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 360, bottom: 300, width: 360, height: 300, x: 0, y: 0 }; }
  focus() {} blur() {} scrollTo() {} scrollIntoView() {} closest(_?: string): El | null { return null; } animate() { return { cancel() {}, finished: Promise.resolve() }; }
  /** Only by the class of the last one in the selector. */
  querySelectorAll(q: string) { const c = q.split(/[\s>]+/).at(-1)!; return this.all().filter((n) => c[0] === '.' && String(n.attrs.class ?? '').split(' ').includes(c.slice(1))); }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  /** Everything in it. */
  all(): El[] { return this.childNodes.flatMap((n) => [n, ...n.all()]); }
  text(): string { return this.data + this.childNodes.map((n) => n.text()).join(''); }
  /** The button with this name or these words. */
  button(name: string): El | undefined { return this.all().find((n) => n.localName === 'button' && (n.attrs['aria-label'] === name || n.text() === name)); }
  tap() { if (this.attrs.disabled) return; const e = { type: 'click', target: this, currentTarget: this, detail: 1, preventDefault() {}, stopPropagation() {} }; this.hears.click?.call(this, e); }
}
const make = (n: string) => new El(1, n);
/** What such a page has to make things with. */
export const maker = { createElement: make, createElementNS: (_: string, n: string) => make(n), createTextNode: (s: string) => Object.assign(new El(3, '#text'), { data: s }), createComment: () => new El(8, '#comment') };
