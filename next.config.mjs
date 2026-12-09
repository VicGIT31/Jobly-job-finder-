/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // Keep the actual 127.0.0.1 origin in native-window redirects.
  skipMiddlewareUrlNormalize: true,
  outputFileTracingExcludes: {
    "/*": [
      ".cache/**/*",
      "reports/**/*",
      ".env*",
      "data/**/*",
      "build/**/*",
      "release/**/*",
      "delivery/**/*",
      "node_modules/typescript/**/*",
      "node_modules/@img/**/*",
      "node_modules/sharp/**/*",
      "node_modules/caniuse-lite/**/*",
    ],
  },
  webpack(config, { isServer }) {
    if (!isServer) {
      // Le score de correspondance (calculé côté client sur les cartes) importe
      // indirectement `server/ingest/dedup`, qui charge `crypto` sans l'utiliser
      // dans le chemin client. Sans ceci, webpack embarquait ~320 Ko de
      // polyfill crypto dans /offres. Un alias (et non `fallback`, que Next
      // redéfinit au niveau des règles) remplace le module par un module vide.
      config.resolve.alias = { ...config.resolve.alias, crypto: false };
    }
    return config;
  },
};

export default nextConfig;
