/** The picture that stands for the video: a frame of it, a photo, or either with words and stickers on top. */
import { duration, newMedia, newProject, type Project } from './model';

/** For how long the cover stands at the start of an exported file. Apps such as WhatsApp show the first frame. */
export const COVER_TIME = 0.1;

/** What to draw for the cover, and at which second of it. */
export function coverShot(p: Project): { p: Project; at: number } | null {
  const c = p.cover;
  if (!c) return null;
  if (c.sub) return { p: { ...c.sub, w: p.w, h: p.h }, at: duration(c.sub) / 2 };
  if (c.asset) return { p: newProject({ w: p.w, h: p.h, fps: p.fps, main: [newMedia(c.asset, 2, { fit: 'fill' })] }), at: 1 };
  return { p, at: Math.max(0, Math.min(c.t, duration(p) - 0.02)) };
}
