/** Times and sizes as people read and write them. */
export const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const clock = (s: number, frames = false, fps = 30) => { s = Math.max(0, s + 1e-6); const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}${frames ? `.${String(Math.floor((s % 1) * fps)).padStart(2, '0')}` : ''}`; };
/** "85", "1:25", "1:25.5" or "1:02:03" in seconds. Null when it is something else. */
export function parseTime(s: string): number | null {
  const m = s.trim().replace(/,/g, '.').match(/^(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)$/);
  return m && +(m[1] ?? 0) * 3600 + +(m[2] ?? 0) * 60 + +m[3];
}
