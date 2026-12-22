/** Sounds made on the device by code. They are original and free to use in published videos. (Recorded ones: recorded.gen.ts) */
export type Stereo = [left: Float32Array, right: Float32Array];

export interface SfxDef {
  id: string; name: string; ml: string; cat: string;
  /** Returns samples in -1..1 at the given rate. Must be repeatable: use the seeded noise in synth.ts, not Math.random. */
  gen(sr: number): Float32Array | Stereo;
}
export interface MusicDef {
  id: string; name: string; ml: string; cat: string;
  bpm: number;
  /** Seconds. The end should lead back to the start so the track can loop. */
  dur: number;
  gen(sr: number): Stereo;
}
