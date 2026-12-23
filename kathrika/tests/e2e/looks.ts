/** Test page: every look of the app, drawn and compared with how it should be. Driven from looks.mjs. */
import * as looks from '@/trial/looks';
import { measure, tooFar } from '@/trial/compare';
import want from '@/trial/looks.json';

Object.assign(window, { looks: { ...looks, measure, tooFar, want } });
