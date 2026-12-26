/**
 * What an iPhone is told about the sound of this page. It is one switch for everything: "playback" is heard with the silent switch on too, but takes the microphone away from whoever uses it,
 * so it has to be "play-and-record" as long as anybody does. Camera and voice recorder know nothing of each other, nor of a second camera that comes while the first is still being opened.
 * So they are counted here.
 */
let using = 0;
const tell = (type: string) => { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = type; };

/** Somebody is about to use the microphone. What this gives is called when they no longer do; more than once does no harm. */
export function microphone(): () => void {
  let on = true;
  using++; tell('play-and-record');
  return () => { if (!on) return; on = false; if (!--using) tell('playback'); };
}
/** Something is to be heard. */
export function speaker() { if (!using) tell('playback'); }
