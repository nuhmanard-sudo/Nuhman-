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

test('the phone has one message for all jobs that go on behind another app, and keeps it until the last has ended', async () => {
  vi.useFakeTimers({ toFake: ['performance'] }); vi.advanceTimersByTime(5000);
  const told: string[] = [];
  vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { Kathrika: { working: async (o: { on: boolean; percent?: number; title?: string }) => { told.push([o.on ? 'on' : 'off', o.percent ?? o.title ?? ''].join(' ').trim()); } } } } });
  const { goOnBehind } = await import('@/platform'), later = () => vi.advanceTimersByTime(1000), said = () => told.splice(0).join(', ');
  // a large film is on its way to the gallery, and the next one is made meanwhile
  const save = goOnBehind('Saving', 'one')!; save.tell(0.1); later();
  const make = goOnBehind('Making', 'two')!; make.tell(0.05); save.tell(0.5); later(); save.tell(0.6); make.tell(0.1);
  expect(said()).toBe('on Saving, on 10, on Making, on 5, on 10');
  save.end({ title: 'Ready', text: '' }); later(); make.tell(0.2);
  expect(said()).toBe('on 20');
  make.end({ title: 'Ready', text: '' }); make.end();
  expect(said()).toBe('off Ready');
  // the newer one is ready first: the other is shown again
  const a = goOnBehind('Saving', 'one')!, b = goOnBehind('Making', 'two')!; b.end(); later(); a.tell(0.9); a.end();
  expect(said()).toBe('on Saving, on Making, on Saving, on 90, off');
  vi.useRealTimers(); vi.unstubAllGlobals();
});
