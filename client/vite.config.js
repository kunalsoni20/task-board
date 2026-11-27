import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app runs on port 5175 and the API on port 5002.
// The proxy forwards every request that starts with /api to the API,
// so the browser only ever talks to one address and there are no CORS problems.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    proxy: {
      '/api': 'http://localhost:5002',
    },
  },
});
