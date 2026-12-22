/** Music and sounds by other people that the app loads from the internet when they are wanted. */

/** Who made a work, and what its licence asks for. */
export interface Credit {
  title: string; by: string;
  /** Short name of the licence, such as "CC BY 4.0". */
  lic: string;
  /** Address of the licence. */
  terms?: string;
  /** The work's own page. */
  page?: string;
  /** Address of the file. A work that is in the app already is found by it. */
  src: string;
}
export interface Work {
  id: string; name: string; url: string; credit: Credit;
  dur?: number; bpm?: number;
  /** Groups of the Music tab. */
  cats?: string[];
  /** More words to find it by. */
  words?: string;
}

export const MACLEOD = 'Kevin MacLeod', INCOMPETECH = 'https://incompetech.com/music/royalty-free/';

/** Reads public/data/incompetech.txt (written by tools/music-list.mjs). */
export function parseMusic(text: string): Work[] {
  return text.split('\n').filter((l) => l && l[0] !== '#').map((l) => {
    const [name, other, sec, bpm, cats, isrc, words] = l.split('\t'), file = other || name, url = `${INCOMPETECH}mp3-royaltyfree/${encodeURIComponent(file)}.mp3`;
    return { id: 'inc:' + file, name, url, dur: +sec || undefined, bpm: +bpm || undefined, cats: cats.split(' '), words, credit: { title: name, by: MACLEOD, lic: 'CC BY 4.0', terms: 'https://creativecommons.org/licenses/by/4.0/', page: `${INCOMPETECH}index.html?isrc=${isrc}`, src: url } };
  });
}

/** Public domain works may be used without naming anyone. */
export const mustName = (c: Credit) => !/^(cc0|pdm?\b|public domain|no known)/i.test(c.lic);

/** The words that belong in a video's description. For incompetech.com they are the ones its owner asks for. */
export const creditText = (c: Credit) => (c.by === MACLEOD && c.src.startsWith(INCOMPETECH)
  ? `"${c.title}" ${c.by} (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0 License\nhttp://creativecommons.org/licenses/by/4.0/`
  : `"${c.title}" by ${c.by}${mustName(c) ? ', edited' : ''}${c.page ? `\n${c.page}` : ''}\n${mustName(c) ? 'Licensed under ' : ''}${c.lic}${c.terms ? ` ${c.terms}` : ''}`);
/** The same on one line, for the picture itself. */
export const creditLine = (c: Credit) => `"${c.title}" ${c.by}${c.src.startsWith(INCOMPETECH) ? ' (incompetech.com)' : ''}, ${c.lic}`;

/* ------------------------------------------------------------------ searching */

/** Licences that ask for a name at most. Others would bind the whole video, or forbid earning with it. */
const FREE = /^(cc0|pdm?|public|cc-?by-\d|by$)/i;
const plain = (html: string | undefined) => (html ?? '').replace(/<[^>]*>/g, ' ').replace(/&(amp|quot|#0?39|nbsp|lt|gt);/g, (_, n: string) => ({ amp: '&', quot: '"', '#39': "'", '#039': "'", nbsp: ' ', lt: '<', gt: '>' })[n] ?? ' ').replace(/\s+/g, ' ').trim();
const title = (file: string) => file.replace(/^File:/, '').replace(/\.\w{2,4}$/, '').replace(/_/g, ' ').trim();

interface CommonsPage {
  title: string; index?: number;
  videoinfo?: { url: string; descriptionurl?: string; duration?: number; size?: number; mime?: string; derivatives?: { src: string; type?: string }[]; extmetadata?: Record<string, { value?: string } | undefined> }[];
}
export interface CommonsAnswer { continue?: { gsroffset?: number }; query?: { pages?: CommonsPage[] } }

export const commonsUrl = (q: string, from = 0) => 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
  action: 'query', format: 'json', formatversion: '2', origin: '*',
  // spoken single words for dictionaries make up most of the sounds there
  generator: 'search', gsrnamespace: '6', gsrlimit: '50', gsroffset: String(from), gsrsearch: `filetype:audio ${q} -hastemplate:"Lingua Libre record"`,
  prop: 'videoinfo', viprop: 'url|size|mime|extmetadata|derivatives', viextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Artist|ObjectName',
});
/** Of what Wikimedia Commons found, the works that anyone may use in a video. */
export function readCommons(a: CommonsAnswer): { works: Work[]; next?: number } {
  const works: Work[] = [];
  for (const p of (a.query?.pages ?? []).sort((x, y) => (x.index ?? 0) - (y.index ?? 0))) {
    const v = p.videoinfo?.[0], m = v?.extmetadata, name = title(p.title), dur = v?.duration;
    if (!v || !FREE.test(plain(m?.License?.value) || plain(m?.LicenseShortName?.value).replace(/ /g, '-'))) continue;
    // the same single words, put there by hand: "En-us-rain", "LL-Q36236 (mal)-…"
    if (/^(LL-Q\d|[A-Z][a-z]{1,2}(-[a-z]{2,6})?[- ])/.test(name) && (dur ?? 0) < 4) continue;
    // every phone can play the MP3 that Commons makes of a file, not every one the original
    const mp3 = v.derivatives?.find((d) => /mpeg|mp3/.test(d.type ?? '') || /\.mp3$/.test(d.src))?.src, url = (/mpeg/.test(v.mime ?? '') ? v.url : mp3 ?? v.url).replace(/^\/\//, 'https://');
    if (/midi/.test(v.mime ?? '') && !mp3) continue;
    works.push({ id: 'com:' + p.title, name, url, dur, credit: { title: name, by: plain(m?.Artist?.value) || 'Wikimedia Commons', lic: plain(m?.LicenseShortName?.value) || plain(m?.License?.value), terms: plain(m?.LicenseUrl?.value) || undefined, page: v.descriptionurl, src: url } });
  }
  return { works, next: a.continue?.gsroffset };
}

interface OpenverseWork { id: string; title?: string; url?: string; creator?: string; license?: string; license_version?: string; license_url?: string; foreign_landing_url?: string; duration?: number | null }
export interface OpenverseAnswer { page?: number; page_count?: number; results?: OpenverseWork[] }

export const openverseUrl = (q: string, page = 1) => 'https://api.openverse.org/v1/audio/?' + new URLSearchParams({ q, license: 'cc0,pdm,by', page_size: '20', page: String(page), excluded_source: 'wikimedia_audio' });
export function readOpenverse(a: OpenverseAnswer): { works: Work[]; next?: number } {
  const works = (a.results ?? []).flatMap((r): Work[] => {
    if (!r.url || !FREE.test(r.license ?? '')) return [];
    const lic = r.license === 'cc0' ? 'CC0 1.0' : r.license === 'pdm' ? 'Public domain' : `CC BY ${r.license_version ?? ''}`.trim(), name = title(plain(r.title)) || r.id;
    return [{ id: 'ov:' + r.id, name, url: r.url, dur: r.duration ? r.duration / 1000 : undefined, credit: { title: name, by: plain(r.creator) || 'Unknown', lic, terms: r.license_url, page: r.foreign_landing_url, src: r.url } }];
  });
  return { works, next: (a.page ?? 1) < (a.page_count ?? 1) ? (a.page ?? 1) + 1 : undefined };
}
