import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 5510,
    strictPort: true
  },
  preview: {
    host: true,
    port: 4174,
    strictPort: true
  },
  build: {
    rollupOptions: {
      input: {
        index: resolve(process.cwd(), 'index.html'),
        view: resolve(process.cwd(), 'view.html')
      }
    }
  }
});
