/** Several pictures on one canvas: which layout, how far apart, and what is behind them. */
import { useSignal } from '@preact/signals';
import { cellItems, cellsOf, layoutsFor, MAX_CELLS } from '@/engine/collage';
import type { CollageDef } from '@/data/collages';
import { assetOf } from '@/engine/media/assets';
import { meanSpeed, type Collage, type Project } from '@/engine/model';
import { addCells, PICTURES } from '../actions';
import { Icon } from '../icons';
import { t } from '../i18n';
import { edit, panel, project } from '../state';
import { Cell, chooseFiles, ColorRow, Seg, Sheet, Slider, Strip } from '../widgets';

const HEART = 'M12 23C4 16.500 0 12.500 0 7.500A6.300 6.300 0 0112 4.500 6.300 6.300 0 0124 7.500C24 12.500 20 16.500 12 23z';
/** Small drawing of a layout, in the shape of the canvas. */
export function LayoutIcon({ def, w, h, side = 58 }: { def: CollageDef; w: number; h: number; side?: number }) {
  const k = side / Math.max(w, h), W = w * k, H = h * k;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} class="lay-i" aria-hidden="true">
      {cellsOf(def, W, H, { gap: 4, pad: 3, round: 0 }).map((c) => {
        const bw = c.frame[0] * W, bh = c.frame[1] * H, x = (c.x + 0.5) * W, y = (c.y + 0.5) * H, m = c.mask;
        if (m?.type === 'pen') return <polygon points={m.pts!.map(([a, b]) => `${x + a * bw},${y + b * bh}`).join(' ')} />;
        if (m?.type === 'circle') return <circle cx={x} cy={y} r={bw / 2} class="t" />;
        if (m?.type === 'diamond') return <polygon points={`${x},${y - bh / 2} ${x + bw / 2},${y} ${x},${y + bh / 2} ${x - bw / 2},${y}`} class="t" />;
        if (m?.type === 'heart') return <path d={HEART} transform={`translate(${x - bw / 2} ${y - bh / 2}) scale(${bw / 24} ${bh / 24})`} class="t" />;
        return <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} class={c.top ? 't' : ''} />;
      })}
    </svg>
  );
}

export function CollagePanel() {
  const p = project.value!, c = p.collage, tab = useSignal<'layout' | 'space'>('layout'), items = cellItems(p);
  if (!c) return null;
  const set = (d: Partial<Collage>, tag = '') => edit((q): Project => ({ ...q, collage: { ...q.collage!, ...d } }), tag);
  const left = (i: (typeof items)[number]) => ((assetOf(i.asset)?.dur ?? 0) - i.in) / meanSpeed(i), lens = items.filter((i) => assetOf(i.asset)?.kind === 'video').map(left), short = Math.min(...lens), long = Math.max(...lens), dur = Math.max(...items.map((i) => i.dur));
  const setLen = (d: number) => edit((q) => ({ ...q, layers: q.layers.map((l) => (l.kind === 'media' && l.cell !== undefined ? { ...l, dur: d } : l)) }));
  return (
    <Sheet title={t('collage')} tabs={<Seg opts={[['layout', t('layouts')], ['space', t('spaces')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}
      extra={<button type="button" class="ib" aria-label={t('add_clip')} disabled={items.length >= MAX_CELLS} onClick={async () => void addCells(await chooseFiles(p.photo ? 'image/*' : PICTURES, MAX_CELLS - items.length))}><Icon n="plus" s={22} /></button>}>
      {tab.value === 'layout' ? (
        <>
          <div class="grid lays">{layoutsFor(items.length).map((d) => <Cell key={d.id} on={c.id === d.id} onClick={() => set({ id: d.id })}><LayoutIcon def={d} w={p.w} h={p.h} /></Cell>)}</div>
          <p class="hint">{t('collage_hint')}</p>
        </>
      ) : (
        <>
          <Slider label={t('gap')} value={c.gap} min={0} max={8} step={0.1} def={1.6} onInput={(v) => set({ gap: v }, 'gap')} />
          <Slider label={t('margin')} value={c.pad} min={0} max={12} step={0.1} def={1.6} onInput={(v) => set({ pad: v }, 'pad')} />
          <Slider label={t('round')} value={c.round} min={0} max={25} step={0.5} def={0} onInput={(v) => set({ round: v }, 'round')} />
          {lens.length > 1 && long - short > 0.2 && !p.photo && <Seg opts={[['short', t('until_short')], ['long', t('until_long')]]} value={Math.abs(dur - short) < 0.1 ? 'short' : Math.abs(dur - long) < 0.1 ? 'long' : undefined} onPick={(v) => setLen(v === 'short' ? short : long)} />}
          <ColorRow value={p.bg.t === 'color' ? p.bg.c : undefined} onPick={(v) => edit((q) => ({ ...q, bg: { t: 'color', c: v } }), 'bg')} />
          <Strip class="row acts"><button type="button" class="pill" onClick={() => { panel.value = { id: 'canvas', tab: 'bg' }; }}><Icon n="bg" s={18} />{t('background')}</button><button type="button" class="pill" onClick={() => { panel.value = { id: 'canvas', tab: 'ratio' }; }}><Icon n="canvas" s={18} />{t('ratio')}</button></Strip>
        </>
      )}
    </Sheet>
  );
}
