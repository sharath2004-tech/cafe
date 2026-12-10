import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.urbancrave.pos',
  appName: 'Urban Crave POS',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
