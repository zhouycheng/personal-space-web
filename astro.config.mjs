import { defineConfig } from 'astro/config';
import { presenceAPI, tokenForHost } from './scripts/presence.mjs';
export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [{
    name: 'justinspace-presence',
    hooks: {
      'astro:server:setup': ({server}) => {
        server.middlewares.use(presenceAPI({ getToken: tokenForHost(server.config.server.host) }));
      },
    },
  }],
});
