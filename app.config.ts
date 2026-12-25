import type { ConfigContext, ExpoConfig } from 'expo/config';
import appJson from './app.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const baseConfig = appJson.expo;
  return {
    ...config,
    name: config.name ?? baseConfig.name,
    slug: config.slug ?? baseConfig.slug,
  };
};
