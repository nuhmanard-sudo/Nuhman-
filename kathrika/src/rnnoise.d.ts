declare module '@jitsi/rnnoise-wasm/dist/rnnoise' {
  const load: (o: { wasmBinary: ArrayBuffer }) => Promise<import('./engine/audio/speech').Net>;
  export default load;
}
declare module '@jitsi/rnnoise-wasm/dist/rnnoise-sync' {
  const load: () => import('./engine/audio/speech').Net & { ready: Promise<unknown> };
  export default load;
}
