/** What the person saved for later: looks for words, colours and effects of a clip, and transitions. */
import { uid, type Blend, type ColorProps, type FxRef, type Id, type OwnTrans, type TextItem, type TextStyle } from '@/engine/model';
import { kept } from '@/lib/kept';
import { t } from './i18n';
import { confirmBox, promptBox, say } from './state';

export interface TextLook { id: Id; name: string; style: TextStyle; blend?: Blend; anim?: TextItem['anim'] }
export interface ColorLook extends ColorProps { id: Id; name: string; fx?: FxRef[] }
export interface TransLook { id: Id; name: string; dur: number; own: OwnTrans }
export interface Looks { text: TextLook[]; color: ColorLook[]; trans: TransLook[] }

const NONE: Looks = { text: [], color: [], trans: [] };
export const { now: myLooks, change: changeLooks, whole: allLooks } = kept<Looks>('looks', NONE, (l) => ({ ...NONE, ...l })); // an earlier version knew no transitions
/** Adds the ones that are not there yet, for example those of a backup. */
export const addLooks = (l: Partial<Looks>) => {
  const add = <T extends { id: Id }>(x: T[], y: T[] = []) => [...x, ...y.filter((z) => !x.some((q) => q.id === z.id))];
  return changeLooks((now) => ({ text: add(now.text, l.text), color: add(now.color, l.color), trans: add(now.trans, l.trans) }));
};

/** Pictures and GIFs from the phone that are used as stickers, the newest first. */
export const { now: myStickers, change: changeStickers, whole: allStickers } = kept<Id[]>('stickers', []);
/** Adds some in front, or at the end. */
export const addStickers = (ids: Id[], end = false) => changeStickers((l) => [...new Set(end ? [...l, ...ids] : [...ids, ...l])]);
export const dropSticker = (id: Id) => changeStickers((l) => l.filter((x) => x !== id));

/** Asks for a name and keeps the look. */
export async function keepLook<K extends keyof Looks>(kind: K, look: Omit<Looks[K][number], 'id' | 'name'>) {
  const what = t(kind === 'trans' ? 'my_trans' : 'my_look'), name = await promptBox(t(kind === 'trans' ? 'name' : 'look_name'), `${what} ${myLooks.peek()[kind].length + 1}`, t('save'));
  if (name === null) return;
  const mine = { ...structuredClone(look), id: uid('l'), name: name.trim() || what };
  void changeLooks((l) => ({ ...l, [kind]: [mine, ...l[kind]] }));
  say(kind === 'trans' ? 'saved' : 'look_kept');
}
export async function dropLook(kind: keyof Looks, id: Id) {
  const x = myLooks.peek()[kind].find((y) => y.id === id);
  if (x && (await confirmBox(`${t('delete')}: ${x.name}?`, t('delete'), true))) void changeLooks((l) => ({ ...l, [kind]: l[kind].filter((y) => y.id !== id) }));
}
