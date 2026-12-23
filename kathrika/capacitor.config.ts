/** Android and iOS shells around the web build. How to build and publish them: docs/PACKAGING.md */
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Drafts belong to the app id: changing it makes phones see a new, empty app.
  appId: 'app.kathrika.editor',
  appName: 'Kathrika',
  webDir: 'dist',
  backgroundColor: '#141415',
  // A finished video crosses to the phone in pieces of 2 MB, and in debug builds each one would be printed to the log.
  loggingBehavior: 'none',
  plugins: {
    // Light icons on the dark app, which reaches under both bars and keeps clear of them itself (env(safe-area-inset-*)).
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
  },
  // The phone test looks into the page through the web view's debugging door. A test build has it open, a build for a store keeps it shut.
  // KATHRIKA_TRIAL=1 opens it in a store build too, so that the test can use that build on a simulated phone (.github/workflows/kathrika-apps.yml).
  // Never set it for a build that goes to a store.
  ...(process.env.KATHRIKA_TRIAL === '1' ? { android: { webContentsDebuggingEnabled: true } } : {}),
};

export default config;
