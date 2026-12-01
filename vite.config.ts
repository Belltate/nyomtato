import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // pdf.js 4 uses top-level await, which needs an ES2022 target (iOS 15+, Chrome 89+).
  build: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
