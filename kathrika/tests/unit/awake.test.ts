/** The screen stays on while somebody waits for something. */
import { expect, test, vi } from 'vitest';

test('the screen stays on for as long as anything is at work, whatever ends first', async () => {
  const told: boolean[] = [];
  vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { Kathrika: { awake: async (o: { on: boolean }) => { told.push(o.on); } } } } });
  vi.stubGlobal('addEventListener', () => {});
  const { busy } = await import('@/ui/state'), { cutRules, cutting } = await import('@/ui/cutting');
  cutRules(() => '');
  expect(told).toEqual([]);
  cutting.value = { id: 'a', share: 0 }; // a background is taken away, which takes minutes for a long clip
  expect(told).toEqual([true]);
  busy.value = { text: 'x' }; cutting.value = { id: 'a', share: 0.5 }; cutting.value = null;
  expect(told).toEqual([true]);
  busy.value = null;
  expect(told).toEqual([true, false]);
  vi.unstubAllGlobals();
});
