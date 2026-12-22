/** Preact 11 leaves numbers in `style` as they are; sizes and positions here are written as plain numbers meaning pixels. */
import { options } from 'preact';

const PLAIN = /^(opacity|zIndex|order|lineHeight|fontWeight|aspectRatio|scale|flex|flexGrow|flexShrink|gridRow|gridColumn|lineClamp|zoom|--.*)$/;
const before = options.vnode;
options.vnode = (v) => {
  const s = typeof v.type === 'string' ? (v.props as { style?: unknown }).style : null;
  if (s && typeof s === 'object') for (const [k, x] of Object.entries(s)) if (typeof x === 'number' && !PLAIN.test(k)) (s as Record<string, unknown>)[k] = `${x}px`;
  before?.(v);
};
