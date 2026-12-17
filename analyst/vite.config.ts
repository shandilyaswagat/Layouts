import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "/analyst/",
  plugins: [tailwindcss()],
  build: { outDir: "../dist/analyst", emptyOutDir: true },
});
