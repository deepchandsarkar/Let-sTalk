import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite serves the React app on :5173 and proxies API + sockets
// to the Express/Socket.IO server on :3000.
// Build: output goes to client/dist, which server.js serves in production.
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/socket.io': { target: 'http://localhost:3000', ws: true },
    },
  },
});