import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': file('./src') } },
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      input: { main: file('./index.html'), before: file('./before.html'), components: file('./components.html') },
    },
  },
});
