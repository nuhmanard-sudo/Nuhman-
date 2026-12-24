declare module 'shruti-onnx' {
  /** What a fetch gives back, as far as the package reads it. */
  interface Got { ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer>; json(): Promise<unknown> }
  export interface Shruti { cfg: { max_tokens: number }; transcribe(samples: Float32Array, o?: { language?: string | null; beams?: number; loops?: 'off' | 'cut' }): Promise<{ text: string; language: string | null; tokens: number[] }> }
  export function createShruti(o: { ort: unknown; language?: string | null; variant?: '4bit' | 'int8'; baseUrl?: string | null; fetchFn?: (path: string) => Promise<Got>; sessionOptions?: object }): Promise<Shruti>;
}
