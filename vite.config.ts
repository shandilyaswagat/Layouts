import { defineConfig } from "vite";
import sirv from "sirv";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "layoutss-analyst",
      configureServer(server) {
        // The second Vite build owns its React runtime and worker assets.
        server.middlewares.use("/analyst", sirv("dist/analyst", { dev: true }));
      },
      configurePreviewServer(server) {
        server.middlewares.use("/analyst", sirv("dist/analyst"));
      },
    },
  ],
  server: { port: 5173 },
});
