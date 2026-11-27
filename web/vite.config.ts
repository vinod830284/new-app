import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// /v1 is proxied to the local API: one origin, so the httpOnly refresh cookie just works.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/v1': 'http://localhost:3100' } },
  preview: { proxy: { '/v1': 'http://localhost:3100' } },
  test: { environment: 'jsdom' },
});
