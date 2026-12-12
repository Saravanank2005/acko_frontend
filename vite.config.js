import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Customer app :3000 — /api is proxied to the backend :8000 (no CORS anywhere).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    strictPort: true,
    proxy: { "/api": "http://localhost:8000" },
  },
});
