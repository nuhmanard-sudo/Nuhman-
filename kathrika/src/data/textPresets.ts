/** Ready-made text looks. */
import type { TextPreset } from './types';

export const TEXT_PRESETS: TextPreset[] = [
  { id: 'plain', name: 'Plain', ml: 'ലളിതം', cat: 'basic', style: { fill: { t: 'solid', c: '#ffffff' }, shadow: { c: '#000000a0', x: 0, y: 0.04, blur: 0.12 } } },
];
export const TEXT_PRESET_CATS: [id: string, en: string, ml: string][] = [['basic', 'Basic', 'അടിസ്ഥാനം']];
