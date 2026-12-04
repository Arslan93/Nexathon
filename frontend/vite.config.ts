import { defineConfig } from "vite";
export default defineConfig({
  base: "/",
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks: { map: ["leaflet"], react: ["react", "react-dom"] },
      },
    },
  },
});
