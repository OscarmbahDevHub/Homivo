import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // send every /api request to your Express server
    proxy: { "/api": "http://localhost:4000" },
  },
});