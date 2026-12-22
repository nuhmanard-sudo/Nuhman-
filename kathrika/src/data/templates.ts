/** Ready-made videos with places for the person's own clips. */
import type { Named } from './types';
import { newProject, type Project } from '@/engine/model';

export interface TemplateDef extends Named { slots: number; make(): Project }
export const TEMPLATE_CATS: [id: string, en: string, ml: string][] = [['kerala', 'Kerala', 'കേരളം']];
export const TEMPLATES: TemplateDef[] = [{ id: 'starter', name: 'Starter', ml: 'തുടക്കം', cat: 'kerala', slots: 0, make: () => newProject() }];
