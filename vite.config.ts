import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // Caminhos relativos: o build funciona na raiz, numa subpasta (GitHub Pages: /retro-vibe-art/) ou num domínio próprio.
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  build: {
    // render.html: página mínima usada pela CLI (packages/cli) para renderizar sem interface.
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        render: path.resolve(import.meta.dirname, "render.html"),
      },
    },
  },
  server: { port: 5173, host: "127.0.0.1" },
  preview: { port: 4173, host: "127.0.0.1" },
});
