// Draws words of the editor in the browser it is opened in and sends the pictures and what was measured to the address behind `to=`.
const to = new URLSearchParams(location.search).get('to'), say = (what, v) => fetch(`${to}/${what}`, { method: 'POST', mode: 'no-cors', body: typeof v === 'string' ? v : JSON.stringify(v) });
addEventListener('error', (e) => say('note', 'error: ' + e.message)); addEventListener('unhandledrejection', (e) => say('note', 'rejected: ' + (e.reason?.stack ?? e.reason)));
(async () => {
  await say('note', navigator.userAgent + ' at ' + devicePixelRatio);
  const D = await import('/src/data/index.ts'), M = await import('/src/engine/model.ts'), { loadFonts, useFont } = await import('/src/engine/text/fonts.ts'), { layoutText } = await import('/src/engine/text/layout.ts'), { buildSprite } = await import('/src/engine/text/sprite.ts');
  const WORDS = 'എന്റെ കേരളം', all = ['m-mass', 'g-chrome', 't-fire', 'f-bubble', 'd-blue', 'g-royal', 'd-steel'].map((id) => D.TEXT_PRESETS.find((q) => q.id === id));
  await loadFonts(all.map((q) => ({ id: q.style.font, weight: q.style.weight, text: WORDS + 'HOME' })));
  // how much light the same shape throws, as text, as a path and as a picture, compared with the shape itself, and how wide the light is spread compared with half of the blur that was asked for
  const f = useFont('baloo', 800, false, 1).css.replace(/^.*?1px /, ''), lines = [];
  for (const px of [24, 60, 117, 240]) for (const k of [0.35, 0.7]) {
    const W = Math.round(px * 6), H = Math.round(px * 4), blur = px * k, row = [];
    const mk = () => { const e = document.createElement('canvas'); e.width = W; e.height = H; const c = e.getContext('2d'); c.font = `800 ${px}px ${f}`; c.lineJoin = 'round'; c.lineWidth = px * 0.3; return [e, c]; };
    const read = (c) => { const d = c.getImageData(0, 0, W, H).data; let s = 0, sy = 0, syy = 0; for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const a = d[i]; s += a; sy += a * y; syy += a * y * y; } return [s / 255 / px / px, syy / s - (sy / s) ** 2]; };
    const box = (c, how) => { if (how === 'rect') c.fillRect(px * 1.5, px * 1.5, px * 3, px * 0.6); else { c.beginPath(); c.roundRect(px * 1.5, px * 1.5, px * 3, px * 0.6, px * 0.2); c.fill(); } };
    const shapes = { rect: (c) => box(c, 'rect'), path: (c) => box(c, 'path'), letters: (c) => c.fillText('എന്റെ', px * 1.5, px * 2.2), outline: (c) => c.strokeText('എന്റെ', px * 1.5, px * 2.2) };
    for (const [name, shape] of Object.entries(shapes)) {
      const [e0, c0] = mk(); shape(c0); const [s0, v0] = read(c0), one = (draw) => { const [, c] = mk(); c.shadowColor = '#000'; c.shadowBlur = blur; c.shadowOffsetX = W * 2; draw(c); const [s, v] = read(c); return `${(s / s0).toFixed(2)}×, ${(Math.sqrt(Math.max(0, v - v0)) / (blur / 2)).toFixed(2)} wide`; };
      row.push(`${name} ${one((c) => { c.translate(-W * 2, 0); shape(c); })}; its picture ${one((c) => c.drawImage(e0, -W * 2, 0))}`);
    }
    lines.push(`px ${px} blur ${blur.toFixed(0)}: ${row.join(' | ')}`);
  }
  await say('light', '\n' + lines.join('\n'));
  const jpeg = (e) => e.toDataURL('image/jpeg', 0.85).split(',')[1];
  // the picture that goes to the graphics chip, put together by the canvas itself
  const whole = (style, scale, unit = 'all') => {
    const st = { ...structuredClone(M.TEXT0), size: 17, ...style }, L = layoutText(WORDS, st, 1080, 1080), s = buildSprite(L, st, unit, scale), e = document.createElement('canvas'), x = e.getContext('2d'), a = s.canvas;
    e.width = a.width; e.height = a.height; x.fillStyle = '#4a5a6a'; x.fillRect(0, 0, e.width, e.height); x.drawImage(a, 0, 0); return jpeg(e);
  };
  for (const q of all) for (const [k, scale] of [['', 0.64], ['-small', 0.1342]]) await say('picture/' + q.id + k, whole(q.style, scale));
  await say('picture/t-fire-char', whole(all[2].style, 0.4, 'char'));
  // and the way they really go: through the graphics chip, compared with how they should be
  if (!new URLSearchParams(location.search).get('flat')) {
    await import('/tests/e2e/looks.ts');
    const { names, draw, end, measure, want } = window.looks, list = names(), got = {}, t0 = performance.now();
    for (let i = 0; i < list.length; i += 10) if (list.slice(i, i + 10).some((n) => /^(words|title|sticker) /.test(n))) Object.assign(got, await draw(i, 10));
    const l = measure(want, got); end?.();
    await say('looks', `${l.length} looks in ${((performance.now() - t0) / 1000).toFixed(0)} s\n` + l.slice(0, 80).map((x) => `${x.apart.toFixed(2)} ${x.most.toFixed(0)} ${x.id}: ${x.why}`).join('\n'));
  }
  await say('over', 'over');
})();
