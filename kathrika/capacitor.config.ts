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
};

export default config;
