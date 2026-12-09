import devServer from "@hono/vite-dev-server";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    // Compiles the page's JSX and keeps component state across edits (fast refresh).
    react(),
    // Runs the Hono app inside the Vite dev server, so `npm run dev` serves page and API on
    // the same URL. Every path that does not start with /api/ is left to Vite.
    devServer({
      entry: "src/server/app.ts",
      exclude: [/^(?!\/api\/).*/],
    }),
  ],
  // Several pages, not a single-page app: in dev an unknown path is a 404 instead of
  // silently showing index.html (with "spa", /lite showed the main page).
  appType: "mpa",
  build: {
    // Two separate pages. In dev Vite serves any HTML file it finds, but the build only
    // compiles the ones listed here: a page missing from this list works locally and is
    // missing online.
    rolldownOptions: {
      input: {
        main: "index.html",
        lite: "lite/index.html",
      },
    },
  },
});
