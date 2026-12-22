/** Thrown when the person stops a long job. */
export class Cancelled extends Error {}
/** Lets the screen catch up during long work. */
export const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
