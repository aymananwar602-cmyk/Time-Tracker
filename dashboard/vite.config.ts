import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // `host` also serves the page on the local network, so reset links open on a phone.
  server: { port: 5174, strictPort: true, host: true },
});
