import { useEffect } from 'preact/hooks';
import { CameraScreen, filming } from './camera';
import { Editor } from './editor';
import { FmlPage, FontsPage } from './fontpages';
import { Home } from './home';
import { lang } from './i18n';
import { screen } from './state';
import { Templates } from './templates';
import { Overlays } from './widgets';

export function App() {
  const s = screen.value;
  useEffect(() => { document.documentElement.lang = lang.value; }, [lang.value]);
  return (
    <>
      {s === 'home' && <Home />}
      {s === 'templates' && <Templates />}
      {s === 'fonts' && <FontsPage />}
      {s === 'fml' && <FmlPage />}
      {s === 'edit' && <Editor />}
      {filming.value && <CameraScreen />}
      <Overlays />
    </>
  );
}
