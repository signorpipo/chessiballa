// Builds the invented sample data: about 100 made-up Milan nights over two months, their
// flyers and gallery images (our own SVGs, no people), a fake progress log and edge-case
// scenarios for the page. Nothing here is real: invented venues, streets, DJs and
// organisers; ticket, sign-up and profile links point to example.org; no source links.
//
// Usage: node scripts/sample/build.mjs (or npm run sample)
//   src/server/sample-data/events.json     every invented night, Dec 2026 - Feb 2027
//   src/server/sample-data/log.json        a short progress log (about 4.5 s)
//   src/server/sample-data/scenarios.json  one click each: many, few, none, failed, stress...
//   public/sample/*.svg                    flyers and gallery images, served at /sample/
//   scripts/sample/preview/*.html          contact sheets of those images, for us only:
//                                          open them in `npm run dev` at
//                                          /scripts/sample/preview/flyers.html
//
// Edit catalog.mjs (nights) and details.mjs (expanded card), then run it again.
// src/server/sample-run.ts turns the nights into the sample run that /api/run serves.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const data = path.join(root, "src", "server", "sample-data");
const images = path.join(root, "public", "sample");
// Not in public/: everything there is published with the site.
const preview = path.join(here, "preview");
const step = (script, ...args) =>
  execFileSync(process.execPath, [path.join(here, script), ...args], {
    stdio: "inherit",
  });

step("expand.mjs", path.join(data, "events.json"));
step("log.mjs", path.join(data, "log.json"));
step(
  "scenarios.mjs",
  path.join(data, "events.json"),
  path.join(data, "scenarios.json"),
);
step("flyers.mjs", images, preview);
step("gallery.mjs", path.join(data, "events.json"), images, preview);
