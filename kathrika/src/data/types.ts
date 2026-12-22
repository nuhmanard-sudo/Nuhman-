/** Shapes of the content libraries. */
import type { Recipe } from '@/engine/color/lut';
import type { TextStyle, Blend } from '@/engine/model';

export interface Named { id: string; name: string; ml?: string; cat: string }
export interface Param { name: string; ml?: string; def: number }

/** `glsl` defines `vec4 fx(vec2 uv)`; see fxSource in engine/gl/shaders.ts for what it can use. */
export interface FxDef extends Named {
  glsl: string;
  /** Radius of the blurred copy B(uv), as a fraction of the picture height. */
  blur?: number;
  a?: Param; b?: Param;
  color?: string;
  /** Starting strength, 0..1. */
  amt?: number;
  /** Strength in its small preview, where the usual one would hide the picture. */
  show?: number;
}
/** `glsl` defines `vec4 trans(vec2 uv)`; uProg runs 0..1. */
export interface TransDef extends Named { glsl: string; dur?: number; color?: string; a?: number }
export interface FilterDef extends Named { r: Recipe }
/** Drawn in a box 100 units high and 100 * ar wide, centred on the origin. */
export interface StickerDef extends Named {
  ar?: number;
  anim?: boolean;
  color?: string;
  /** Stickers with editable words. */
  text?: string;
  draw(c: CanvasRenderingContext2D, t: number, o: { color: string; text: string }): void;
}
/** `glsl` defines `vec3 scene(vec2 uv)` with y down. */
export interface SceneDef extends Named { glsl: string; c?: string[]; /** Shown in the stock library, not only in templates. */ stock?: boolean }
export interface TextPreset extends Named { style: Partial<TextStyle>; sample?: string; blend?: Blend }
