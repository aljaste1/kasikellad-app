import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Tootmises on sait alamteel (nt https://loovnoor.ee/loput66-app/); arenduses base jääb "/".
// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  base: command === "serve" ? "/" : "/loput66-app/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
