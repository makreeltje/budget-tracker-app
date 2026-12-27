/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
  server: {
    port: 5173,
    // The dev server talks to the API on 8000; in the container both are same-origin.
    proxy: { "/api": { target: "http://localhost:8000", changeOrigin: true } },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        // A function, not an object map: Vite 8 bundles with rolldown, which only takes
        // the callback form. There used to be a "charts" chunk here as well for recharts
        // and its d3-*/victory-vendor tree; the charts are hand-drawn SVG now, so the only
        // dependency left worth splitting off is React itself.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return;
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) {
            return "react";
          }
        },
      },
    },
  },
});
