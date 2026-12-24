/**
 * The models that turn speech into text on the phone itself. Neither comes with the app: the one that somebody chooses is fetched once and kept.
 * Measured on the 400 Malayalam test recordings of FLEURS (CC BY 4.0), marks left out: Koyal gets 17 % of the words and 4 % of the letters wrong,
 * Shruti 35 % and 16 %. Whisper, which most apps use, is no use for Malayalam.
 */
export type ModelId = 'koyal' | 'shruti';
export interface ModelFile { name: string; bytes: number; sha256: string }
export interface SpeechModel {
  id: ModelId;
  /** Where its files are, with a "/" at the end. */
  from: string;
  files: ModelFile[];
  /** Who made it, and under which licence. CC BY wants the maker named. */
  by: string; lic: string; page: string;
  /** Gigabytes of memory a phone should have for it. */
  needs: number;
}

/** Whoever keeps copies of the files on a server of their own changes this one line, and keeps the folders below it as they are. */
export const HUB = 'https://huggingface.co/';

export const MODELS: Record<ModelId, SpeechModel> = {
  // 120 million numbers, made for Malayalam alone, writes commas and full stops, and says when each piece of a word was spoken
  koyal: {
    id: 'koyal', from: `${HUB}adalat-ai/koyal-ml-120m-1.0-onnx/resolve/ed18dec018d95dd099ce22dbd6e951dd1e28bf55/`, by: 'Adalat AI', lic: 'CC BY 4.0', page: 'https://huggingface.co/adalat-ai/koyal-ml-120m-1.0', needs: 6,
    // the small ones first: a place that does not have what is wanted is found out before 185 MB are fetched
    files: [
      { name: 'vocab.txt', bytes: 6378, sha256: 'c2db7814441179ee8eb587120d9449fc398971b3197aa53136e0f104625ebfa4' },
      { name: 'decoder_joint-model.int8.onnx', bytes: 15525158, sha256: '354d3daef927028d60be6276b1e13a0161e26540936de3270bddb547369ef488' },
      { name: 'encoder-model.int8.onnx', bytes: 185341627, sha256: 'ad348c42d49b500fd6b46b2bc895827adb596d484af7939964ec2ece46cab431' },
    ],
  },
  // 55 million numbers: Malayalam, English, and the two mixed, with English words in Latin letters
  shruti: {
    id: 'shruti', from: `${HUB}udgamlabs/Shruti-ONNX/resolve/a15d53d46583a36213432797e4f5318d9f552437/ml/onnx-int8/`, by: 'Udgam Labs', lic: 'Apache 2.0', page: 'https://huggingface.co/udgamlabs/Shruti-ONNX', needs: 3,
    files: [
      { name: 'shruti.json', bytes: 103823, sha256: '0250a38e02a6355d85c14e6328e98999215ed5c3e419109211993dee892eb537' },
      { name: 'frontend.onnx', bytes: 911143, sha256: '0457d948c74b62e12b5d652d275269331092e13b22a2cdf64d2773c639a2b276' },
      { name: 'encoder.onnx', bytes: 19633861, sha256: 'a66f8d55fef125dedf8accb9bb3c7221eaa1af22063bbcbf411ef8cd5ad6f22f' },
      { name: 'decoder.onnx', bytes: 32846775, sha256: '5edf2c9e893afeaaa9de360f6d7a29bf30a9c8b27b8a2b6a9e0aa54897032836' },
    ],
  },
};
export const bytesOf = (m: SpeechModel) => m.files.reduce((n, f) => n + f.bytes, 0);
/** Where the app fetches a model's files. Somebody who tries a server of their own can name it on the phone, without a new app: the files of each model lie there in a folder of its name. */
export function placeOf(m: SpeechModel): string {
  try { const own = localStorage.getItem('kathrika.speech.at'); if (own) return `${own.replace(/\/*$/, '/')}${m.id}/`; } catch { /* nothing is kept here */ }
  return m.from;
}

/** What is to be recognised: Malayalam with the larger or the smaller model, or English, which only the smaller one knows. */
export type Tongue = 'ml' | 'ml-small' | 'en';
export const modelFor = (t: Tongue): ModelId => (t === 'ml' ? 'koyal' : 'shruti');
