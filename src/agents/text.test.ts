import assert from "node:assert/strict";
import { test } from "node:test";
import { nightTimes } from "./dates.js";
import { cleanName, midnightNote, sameName, slug } from "./text.js";

test("slug drops accents and punctuation", () => {
  assert.equal(slug("Armani/Privé  (giovedì)"), "armani-prive-giovedi");
});

test("sameName matches whole names only", () => {
  assert.ok(sameName("Contatto", "Contatto Club"));
  assert.ok(sameName("The Beach Club Milano", "the beach"));
  assert.ok(!sameName("Contatto", "Contattone"));
  assert.ok(!sameName("", "Contatto"));
});

test("cleanName drops emoji, fancy letters and a final comment", () => {
  assert.equal(cleanName("𝗧𝗼𝗶𝗹𝗲𝘁  Angels 🎉"), "Toilet Angels");
  assert.equal(cleanName("RebelNight (with SuperQueens)"), "RebelNight");
  assert.equal(cleanName("(Queer)"), "(Queer)");
  assert.equal(cleanName("B(A)R Night"), "B(A)R Night");
});

test("midnightNote explains which night it is", () => {
  const late = nightTimes("2026-12-05", "00:00");
  const note = "Notte tra sabato e domenica.";
  assert.equal(midnightNote("2026-12-05", late, null), note);
  assert.equal(
    midnightNote("2026-12-05", late, "Due sale."),
    `${note} Due sale.`,
  );
  const early = nightTimes("2026-12-05", "23:00");
  assert.equal(midnightNote("2026-12-05", early, null), null);
});
