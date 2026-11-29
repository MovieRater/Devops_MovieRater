// Bundles the API server (server/api) into one file for the image: node dist-api/index.cjs
// The public VITE_ values are built in, as in the browser bundle. Never add secrets here.
import { build } from 'esbuild';

const PUBLIC_VALUES = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_TMDB_API_KEY', 'VITE_TMDB_BASE_URL'];

await build({
  entryPoints: ['server/api/index.ts'],
  outfile: 'dist-api/index.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  legalComments: 'none',
  logLevel: 'info',
  define: Object.fromEntries(
    PUBLIC_VALUES.map((name) => [`process.env.${name}`, JSON.stringify(process.env[name] ?? '')]),
  ),
});
