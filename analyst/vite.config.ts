import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "/analyst/",
  resolve: { dedupe: ["react", "react-dom"] },
  plugins: [tailwindcss()],
  build: { outDir: "../dist/analyst", emptyOutDir: true },
});
