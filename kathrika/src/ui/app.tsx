import { useEffect, useErrorBoundary } from 'preact/hooks';
import { AdStrip } from './ads';
import { CameraScreen, filming } from './camera';
import { Editor } from './editor';
import { wanted } from './files';
import { FmlPage, FontsPage } from './fontpages';
import { Gallery } from './gallery';
import { LanguagesPage } from './languages';
import { Home } from './home';
import { Report, reporting } from './report';
import { lang, t } from './i18n';
import { shut, Shut } from './room';
import { SettingsPage } from './settings';
import { Sharing } from './share';
import { covered, mend, panel, saveNow, screen } from './state';
import { chosen, Templates } from './templates';
import { Overlays } from './widgets';

export function App() {
  const s = screen.value;
  // a fault in one screen must not leave the person in front of an empty page: the draft is saved and they can go on
  const [fault, again] = useErrorBoundary((e) => { console.error(e); void saveNow(); });
  useEffect(() => { document.documentElement.lang = lang.value; }, [lang.value]);
  if (shut.value) return <Shut />;
  if (fault) return reporting.value ? <><Report /><Overlays /></> : <div class="page oops"><p>{t('fault')}</p><button type="button" class="btn pri" onClick={() => { panel.value = null; mend(); again(); }}>{t('go_on')}</button><button type="button" class="tx" onClick={() => { panel.value = null; filming.value = null; screen.value = 'home'; again(); }}>{t('to_home')}</button><button type="button" class="tx" onClick={() => { reporting.value = true; }}>{t('report')}</button></div>;
  return (
    <>
      <div class="under" inert={covered.value || !!wanted.value}>
      {s === 'home' && <Home />}
      {s === 'templates' && <Templates />}
      {s === 'fonts' && <FontsPage />}
      {s === 'langs' && <LanguagesPage />}
      {s === 'fml' && <FmlPage />}
      {s === 'settings' && <SettingsPage />}
      {s === 'edit' && <Editor />}
      {!filming.value && !wanted.value && (s === 'home' || (s === 'templates' && !chosen.value)) && <AdStrip />}
      {filming.value && <CameraScreen />}
      {reporting.value && <Report />}
      <Sharing />
      </div>
      {wanted.value && <Gallery />}
      <Overlays />
    </>
  );
}
