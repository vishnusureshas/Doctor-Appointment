import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.js',
    // The default 5s is too tight on slower CI/build machines (cold transforms
    // regularly push the heavier flow tests past it).
    testTimeout: 15000,
  },
});
