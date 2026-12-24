/** The person's own fonts, and FML text for use outside this app. */
import { useSignal } from '@preact/signals';
import { fonts } from '@/engine/text/fonts';
import { SCRIPTS } from '@/engine/text/scripts';
import { fromLegacyText, toLegacyText } from '@/ml/legacy';
import { isMalayalam } from '@/ml/script';
import { copyText } from '@/platform';
import { dropFont, myFonts, retype } from './fontstore';
import { Icon } from './icons';
import { t } from './i18n';
import { FontCell, importFonts } from './panels/text';
import { confirmBox, say, screen } from './state';
import { IconBtn, Seg } from './widgets';

const Top = ({ title }: { title: string }) => <header class="top"><IconBtn n="back" label={t('back')} onClick={() => { screen.value = 'home'; }} /><b>{title}</b></header>;

export function FontsPage() {
  const list = myFonts.value;
  return (
    <div class="page">
      <Top title={t('my_fonts')} />
      {list.length ? <p class="hint">{t('fonts_hint')}</p> : <div class="nil"><i><Icon n="font" s={36} /></i><b>{t('no_own_fonts')}</b><p>{t('fonts_hint')}</p></div>}
      <button type="button" class="btn pri big" onClick={() => void importFonts()}><Icon n="plus" s={21} />{t('import_font')}</button>
      {list.some((f) => f.unsure) && <p class="hint">{t('font_enc')}</p>}
      <div class="flist">{list.map((f) => { const d = fonts.get(f.id); return (
        <div key={f.id + f.enc}>
          {!d && <p class="font" style={{ justifyContent: 'center' }}><small>{f.name}</small><small>{t('font_failed')}</small></p> /* damaged, and kept by an earlier version */}
          {d && <FontCell f={d} on={false} text={d.can.has('ml') ? 'മലയാളം കത്രിക' : d.script === 'latin' || d.script === 'phone' ? f.name : SCRIPTS[d.script].say} onClick={() => {}} />}
          {d && <select class="in" aria-label={t('font_enc')} value={f.enc} onChange={(e) => void retype(f.id, e.currentTarget.value as 'ml').catch(() => say('font_failed'))}><option value="ml">FML / ML-TT</option><option value="mlb">MLB / ML-KV</option><option value="unicode">{t('enc_uni')}</option></select>}
          <IconBtn n="trash" label={`${t('delete')}: ${f.name}`} onClick={async () => { if (await confirmBox(`${t('delete')}: ${f.name}?`, t('delete'), true)) await dropFont(f.id); }} s={20} />
        </div>
      ); })}</div>
    </div>
  );
}

export function FmlPage() {
  const text = useSignal(''), kind = useSignal<'fml' | 'mltt' | 'mlb'>('fml');
  const back = !!text.value.trim() && !isMalayalam(text.value), out = !text.value.trim() ? '' : back ? fromLegacyText(text.value, kind.value === 'mlb' ? 'mlb' : 'ml') : toLegacyText(text.value, kind.value);
  return (
    <div class="page">
      <Top title={t('fml_tool')} />
      <Seg opts={[['fml', 'FML'], ['mltt', 'ML-TT'], ['mlb', 'ML-KV']]} value={kind.value} onPick={(v) => { kind.value = v; }} />
      <textarea class="in ta tallta" value={text.value} placeholder="എന്റെ കേരളം" aria-label={t('text')} onInput={(e) => { text.value = e.currentTarget.value; }} />
      <div class="swap"><Icon n="down" s={20} /></div>
      <textarea class="in ta tallta out" readOnly value={out} aria-label={back ? t('enc_uni') : 'FML'} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" class="btn pri big" disabled={!out} onClick={async () => say((await copyText(out)) ? 'copied' : 'copy_failed')}><Icon n="copy" s={20} />{back ? t('copied').replace(/.*/, t('enc_uni')) : t('copy_fml')}</button>
    </div>
  );
}
