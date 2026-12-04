import assert from "node:assert/strict";
import { test } from "node:test";
import {
  signupFields,
  signupFromPage,
  UNKNOWN_SIGNUP,
  venueSignup,
} from "./signup.js";

const PAGE = "https://www.hotdogclubmilano.it/evento/serata/";

// Lines as pageText gives them for Hot Dog's event pages (2026-12-04).
const box = (lines: string[]) =>
  ["Dress code", "No Dress Code", "Per entrare", ...lines, "Dove"].join("\n");

test("signupFields reads required, optional and no", () => {
  assert.equal(signupFields("required").signup, "required");
  assert.equal(signupFields("Obbligatoria").signup, "required");
  assert.equal(signupFields("optional").signup, "optional");
  assert.equal(signupFields("no").signup, "no");
  assert.equal(signupFields("nessuna lista").signup, "no");
});

test("signupFields never guesses", () => {
  for (const value of [
    "",
    "unknown",
    "probably required",
    "required?",
    "not stated",
    "guest list",
  ])
    assert.deepEqual(signupFields(value), UNKNOWN_SIGNUP, value);
});

test("signupFields keeps the note and a usable link", () => {
  const fields = signupFields(
    "optional",
    "https://form.it/lista",
    "In lista due drink inclusi",
  );
  assert.deepEqual(fields, {
    signup: "optional",
    signupUrl: "https://form.it/lista",
    signupNote: "In lista due drink inclusi",
  });
  assert.equal(signupFields("required", "none", "none").signupNote, null);
});

test("signupFields drops chat, social and plain-http links", () => {
  for (const url of [
    "https://wa.me/393331234567",
    "https://t.me/franciscusf",
    "https://www.instagram.com/club/",
    "http://form.it/",
  ])
    assert.equal(signupFields("required", url).signupUrl, null, url);
  assert.equal(signupFields("no", "https://form.it/").signupUrl, null);
});

test("signupFromPage reads a mandatory list and its form", () => {
  const text = box(["Serve la tessera ARCO"]).concat(
    "\nLista obbligatoria: iscriviti con il modulo (https://www.sneakersexitaly.it/)",
  );
  assert.deepEqual(signupFromPage(text, PAGE), {
    signup: "required",
    signupUrl: "https://www.sneakersexitaly.it/",
    signupNote: "Lista obbligatoria: iscriviti prima della serata.",
  });
});

test("signupFromPage reads Hot Dog's 'Nessuna lista' box", () => {
  const text = box(["Nessuna lista", "Serve la tessera ARCO"]);
  assert.deepEqual(signupFromPage(text, PAGE), {
    signup: "no",
    signupUrl: null,
    signupNote: null,
  });
});

test("signupFromPage reads an optional list with a perk", () => {
  const text = [
    box(["Serve la tessera ARCO"]),
    "Ingresso con drink e armadietto/guardaroba &middot; In lista due drink inclusi",
    "Per essere inserito in lista iscriviti qui (https://www.sneakersexitaly.it/sniff-my-sneax-party/) .",
  ].join("\n");
  assert.deepEqual(signupFromPage(text, PAGE), {
    signup: "optional",
    signupUrl: "https://www.sneakersexitaly.it/sniff-my-sneax-party/",
    signupNote: "In lista due drink inclusi.",
  });
});

test("signupFromPage points to the page when the list goes through the organiser", () => {
  const text = [
    box(["Serve la tessera ARCO"]),
    "Come entrare in lista",
    "Scrivi a Franciscus su WhatsApp al 340 824 4204 oppure su Telegram.",
  ].join("\n");
  const fields = signupFromPage(text, PAGE)!;
  assert.equal(fields.signup, "optional");
  assert.equal(fields.signupUrl, PAGE);
  assert.doesNotMatch(fields.signupNote!, /\d{3}/);
});

test("signupFromPage reads a list you join through a Telegram channel", () => {
  const text =
    "Per essere in lista, all'ingresso ti basta mostrare di essere nel canale telegram HOTPARTYITALY";
  assert.match(signupFromPage(text, PAGE)!.signupNote!, /canale Telegram/);
});

test("signupFromPage says nothing when the page doesn't mention a list", () => {
  assert.equal(signupFromPage(box(["Serve la tessera ARCO"]), PAGE), null);
  assert.equal(
    signupFromPage("Iscriviti / tessera\nIscriviti alla newsletter", PAGE),
    null,
  );
});

test("venueSignup knows Main Club's account and nothing else", () => {
  assert.equal(venueSignup("Main Club Milano").signup, "optional");
  assert.match(venueSignup("Main Club").signupNote!, /account/);
  assert.deepEqual(venueSignup("Amnesia"), UNKNOWN_SIGNUP);
});

// --- Review findings (ELIA-33) ---

test("signupFields reads 'no info' and 'no mention' as unknown, not no", () => {
  for (const value of [
    "no info",
    "no mention",
    "no list mentioned",
    "no information on the page",
    "nessuna informazione",
    "n.a.",
  ])
    assert.deepEqual(signupFields(value), UNKNOWN_SIGNUP, value);
});

test("signupFields reads a bare yes as a list that exists, not a required one", () => {
  assert.equal(signupFields("yes").signup, "optional");
  assert.equal(signupFields("sì").signup, "optional");
});

test("signupFields drops social links on any subdomain and listing pages", () => {
  for (const url of [
    "https://m.facebook.com/events/1",
    "https://l.instagram.com/?u=x",
    "https://maps.google.com/x",
    "https://www.ticketnation.it/milano",
    "https://www.hotdogclubmilano.it/eventi-serate/",
  ])
    assert.equal(signupFields("optional", url).signupUrl, null, url);
});

test("signupFromPage doesn't read 'nessuna lista obbligatoria' as required", () => {
  const fields = signupFromPage(
    "Nessuna lista obbligatoria, si entra pagando.",
    PAGE,
  );
  assert.notEqual(fields?.signup, "required");
});

test("signupFromPage finds the form on the line after a mandatory list", () => {
  const text =
    "Lista obbligatoria\nIscriviti con il modulo (https://form.it/lista)";
  assert.equal(signupFromPage(text, PAGE)!.signupUrl, "https://form.it/lista");
});

test("signupFromPage ignores newsletter and card pre-registration links", () => {
  assert.equal(
    signupFromPage(
      "Iscriviti qui alla newsletter (https://club.it/news)",
      PAGE,
    ),
    null,
  );
  const text = [
    "Prenota in lista con l'organizzatore",
    "Iscrizione (https://www.hotdogclubmilano.it/iscrizione/)",
  ].join("\n");
  assert.equal(signupFromPage(text, PAGE)!.signupUrl, PAGE);
});

test("signupFromPage keeps the perk to one sentence, without negations or phones", () => {
  const cut = signupFromPage("In lista fino alle 24. Drink non incluso", PAGE)!;
  assert.doesNotMatch(cut.signupNote ?? "", /non incluso/);
  const phone = signupFromPage(
    "In lista drink incluso scrivendo al 333 123 4567",
    PAGE,
  )!;
  assert.doesNotMatch(phone.signupNote ?? "", /\d{3}/);
});

test("signupFromPage finds the form on another line about the list", () => {
  const text = [
    "Ingresso con drink · In lista due drink inclusi",
    "Sniff My Sneax è la serata fetish del venerdì.",
    "Per essere inserito in lista iscriviti qui (https://form.it/sniff/) .",
  ].join("\n");
  assert.equal(signupFromPage(text, PAGE)!.signupUrl, "https://form.it/sniff/");
});
