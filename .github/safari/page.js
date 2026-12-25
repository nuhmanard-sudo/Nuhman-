// Draws words of the editor in the browser it is opened in and sends the pictures to the address behind `to=`.
const to = new URLSearchParams(location.search).get('to'), say = (what, v) => fetch(`${to}/${what}`, { method: 'POST', mode: 'no-cors', body: typeof v === 'string' ? v : JSON.stringify(v) });
addEventListener('error', (e) => say('note', 'error: ' + e.message)); addEventListener('unhandledrejection', (e) => say('note', 'rejected: ' + (e.reason?.stack ?? e.reason)));
(async () => {
  await say('note', navigator.userAgent + ' at ' + devicePixelRatio);
  const D = await import('/src/data/index.ts'), M = await import('/src/engine/model.ts'), { loadFonts, useFont } = await import('/src/engine/text/fonts.ts'), { layoutText } = await import('/src/engine/text/layout.ts'), { buildSprite } = await import('/src/engine/text/sprite.ts');
  const WORDS = 'എന്റെ കേരളം', all = ['m-mass', 'g-chrome', 't-fire', 'f-bubble', 'd-blue', 'g-royal', 'd-steel'].map((id) => D.TEXT_PRESETS.find((q) => q.id === id));
  await loadFonts(all.map((q) => ({ id: q.style.font, weight: q.style.weight, text: WORDS + 'അവൻ' })));
  const jpeg = (e) => e.toDataURL('image/jpeg', 0.85).split(',')[1];
  // the picture that goes to the graphics chip, put together by the canvas itself
  const whole = (style, scale) => {
    const st = { ...structuredClone(M.TEXT0), size: 17, ...style }, L = layoutText(WORDS, st, 1080, 1080), s = buildSprite(L, st, 'all', scale), e = document.createElement('canvas'), x = e.getContext('2d'), a = s.canvas;
    e.width = a.width; e.height = a.height; x.fillStyle = '#4a5a6a'; x.fillRect(0, 0, e.width, e.height); x.drawImage(a, 0, 0); return jpeg(e);
  };
  for (const q of all) for (const [k, scale] of [['', 0.64], ['-small', 0.1342]]) await say('picture/' + q.id + k, whole(q.style, scale));
  for (const q of all.slice(0, 3)) await say(`picture/${q.id}-plain`, whole({ ...q.style, fill: { t: 'solid', c: '#ffffff' } }, 0.64));
  // the letters by themselves: plain, with several colours, outlined, with several colours made small and made large by the canvas, and word for word
  const seen = new Set(), sizes = [];
  for (const q of all) {
    if (seen.has(q.style.font)) continue; seen.add(q.style.font);
    const e = document.createElement('canvas'), y = e.getContext('2d'), many = (a, b) => { const g = y.createLinearGradient(0, a, 0, b); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffd166'); g.addColorStop(1, '#e85d04'); return g; };
    e.width = 700; e.height = 720; y.fillStyle = '#203040'; y.fillRect(0, 0, 700, 720); y.lineJoin = 'round';
    const css = (px) => useFont(q.style.font, q.style.weight, false, px).css; y.font = css(80);
    y.fillStyle = '#fff'; y.fillText(WORDS, 20, 100);
    y.fillStyle = many(120, 240); y.fillText(WORDS, 20, 220);
    y.strokeStyle = '#7fd0ff'; y.lineWidth = 3; y.strokeText(WORDS, 20, 340);
    y.save(); y.translate(20, 460); y.scale(0.35, 0.35); y.font = css(228); y.fillStyle = many(-300, 60); y.fillText(WORDS, 0, 0); y.restore();
    y.save(); y.translate(20, 580); y.scale(2.5, 2.5); y.font = css(32); y.fillStyle = many(-40, 10); y.fillText(WORDS, 0, 0); y.restore();
    y.font = css(80); y.fillStyle = many(620, 720); let at = 20; for (const w of WORDS.split(' ')) { y.fillText(w, at, 700); at += y.measureText(w + ' ').width; }
    await say('picture/letters-' + q.style.font, jpeg(e));
    for (const w of [WORDS, 'എന്റെ', 'കേരളം', 'ന്റെ', 'അവൻ']) { const m = y.measureText(w); sizes.push([q.style.font, w, ...['width', 'actualBoundingBoxLeft', 'actualBoundingBoxRight', 'actualBoundingBoxAscent', 'actualBoundingBoxDescent', 'fontBoundingBoxAscent', 'fontBoundingBoxDescent'].map((k) => +(m[k] ?? NaN).toFixed(2))]); }
  }
  await say('sizes', sizes);
  // and the way they really go: through the graphics chip, compared with how they should be
  if (!new URLSearchParams(location.search).get('flat')) {
    await import('/tests/e2e/looks.ts');
    const { names, draw, end, measure, want } = window.looks, list = names(), got = {};
    for (let i = 0; i < list.length; i += 10) if (list.slice(i, i + 10).some((n) => /^(words|title|sticker) /.test(n))) Object.assign(got, await draw(i, 10));
    const l = measure(want, got); end?.();
    await say('looks', `${l.length} looks\n` + l.slice(0, 80).map((x) => `${x.apart.toFixed(2)} ${x.most.toFixed(0)} ${x.id}: ${x.why}`).join('\n'));
  }
  await say('over', 'over');
})();
