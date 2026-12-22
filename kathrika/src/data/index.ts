/** One place to look up any piece of content by id. */
import type { ClipAnimDef, TextAnimDef } from '@/engine/anim';
import type { FilterDef, FxDef, SceneDef, StickerDef, TextPreset, TransDef } from './types';
import { EFFECTS } from './effects';
import { OWN_TRANS, TRANSITIONS } from './transitions';
import { CLIP_ANIMS } from './clipAnims';
import { TEXT_ANIMS } from './textAnims';
import { FILTERS } from './filters';
import { STICKERS } from './stickers';
import { SCENES } from './scenes';
import { TEXT_PRESETS } from './textPresets';

const index = <T extends { id: string }>(list: T[]) => {
  const m = new Map(list.map((x) => [x.id, x]));
  if (import.meta.env.DEV && m.size !== list.length) {
    const seen = new Set<string>();
    throw new Error('duplicate id: ' + list.find((x) => seen.size === seen.add(x.id).size)?.id);
  }
  return (id: string): T | undefined => m.get(id);
};

export const fxById = index<FxDef>(EFFECTS);
export const transById = index<TransDef>([...TRANSITIONS, OWN_TRANS]);
export const clipAnimById = index<ClipAnimDef>(CLIP_ANIMS);
export const textAnimById = index<TextAnimDef>(TEXT_ANIMS);
export const filterById = index<FilterDef>(FILTERS);
export const stickerById = index<StickerDef>(STICKERS);
export const sceneById = index<SceneDef>(SCENES);
export const textPresetById = index<TextPreset>(TEXT_PRESETS);
export { EFFECTS, TRANSITIONS, CLIP_ANIMS, TEXT_ANIMS, FILTERS, STICKERS, SCENES, TEXT_PRESETS };
