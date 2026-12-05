import assert from "node:assert/strict";
import { test } from "node:test";
import { eventLinks, linksInPages, profileOf, withLimit } from "./links.js";
import { page } from "./test-helpers.js";

test("an Instagram profile is kept, its posts and reels are not", () => {
  assert.deepEqual(profileOf("https://www.instagram.com/RebelNight_Milano/"), {
    kind: "instagram",
    url: "https://www.instagram.com/rebelnight_milano/",
    handle: "rebelnight_milano",
  });
  assert.equal(profileOf("https://www.instagram.com/p/C1abcDEF/"), null);
  assert.equal(profileOf("https://www.instagram.com/reel/C1abcDEF/"), null);
  assert.equal(
    profileOf("https://www.instagram.com/stories/rebelnight_milano/123/"),
    null,
  );
  assert.equal(profileOf("https://www.instagram.com/explore/tags/gay/"), null);
});

test("tracking parameters are dropped", () => {
  assert.equal(
    profileOf("https://instagram.com/toiletclub?igsh=MXZ4bTRm&utm_source=qr")
      ?.url,
    "https://www.instagram.com/toiletclub/",
  );
  assert.equal(
    profileOf("https://www.hotdogclubmilano.it/evento/x/?utm_source=ig")?.url,
    "https://www.hotdogclubmilano.it/",
  );
  assert.equal(
    profileOf("https://linktr.ee/ToiletClub?utm_source=linktree")?.url,
    "https://linktr.ee/toiletclub",
  );
});

test("only https links are kept", () => {
  assert.equal(profileOf("http://www.instagram.com/toiletclub/"), null);
  assert.equal(profileOf("http://www.hotdogclubmilano.it/"), null);
  assert.equal(profileOf("javascript:alert(1)"), null);
});

test("a Telegram channel is kept, posts and invites are not", () => {
  assert.equal(
    profileOf("https://t.me/s/hotdogclubmilano")?.url,
    "https://t.me/hotdogclubmilano",
  );
  assert.equal(profileOf("https://t.me/hotdogclubmilano/1234"), null);
  assert.equal(profileOf("https://t.me/+AbCdEfGhIjK"), null);
  assert.equal(profileOf("https://t.me/joinchat/AbCdEfGhIjK"), null);
});

test("chats, other social sites and files are not links of a night", () => {
  assert.equal(profileOf("https://wa.me/393331234567"), null);
  assert.equal(profileOf("https://www.facebook.com/toiletclub"), null);
  assert.equal(profileOf("https://www.hotdogclubmilano.it/poster.jpg"), null);
});

test("a link is kept only if it looks like the night, organiser or venue", () => {
  const urls = [
    "https://www.instagram.com/djsomebody/",
    "https://www.instagram.com/ticketnation.it/",
    "https://www.instagram.com/hotdogclubmilano/",
    "https://www.instagram.com/rebelnight_milano/",
    "https://www.xceed.me/en/milano/club/q-club-milano",
    "https://linktr.ee/qclubmilano",
  ];
  assert.deepEqual(eventLinks(urls, ["RebelNight", "Q Club"]), [
    { kind: "instagram", url: "https://www.instagram.com/rebelnight_milano/" },
    { kind: "website", url: "https://linktr.ee/qclubmilano" },
  ]);
  // "Club" alone ties nothing: it is in half the handles.
  assert.deepEqual(eventLinks(urls, ["Hot Dog Club"]), [
    { kind: "instagram", url: "https://www.instagram.com/hotdogclubmilano/" },
  ]);
});

test("the night's links come before the venue's, Instagram first", () => {
  const urls = [
    "https://www.thebeachmilano.it/",
    "https://www.instagram.com/thebeachclubmilano/",
    "https://www.instagram.com/leccomilano/",
  ];
  assert.deepEqual(
    eventLinks(urls, ["Il Borgo delle Perse", "Lecco Milano", "The Beach"]),
    [
      { kind: "instagram", url: "https://www.instagram.com/leccomilano/" },
      {
        kind: "instagram",
        url: "https://www.instagram.com/thebeachclubmilano/",
      },
      { kind: "website", url: "https://www.thebeachmilano.it/" },
    ],
  );
});

test("each address once, at most two of each kind", () => {
  const ig = (handle: string) => ({
    kind: "instagram" as const,
    url: `https://www.instagram.com/${handle}/`,
  });
  assert.deepEqual(withLimit([ig("a"), ig("a"), ig("b"), ig("c")]), [
    ig("a"),
    ig("b"),
  ]);
});

test("links come only from read pages the event names", () => {
  const block = "name: Toilet\nsources: https://linktr.ee/toiletclub";
  const linktree = page(
    "Toilet (https://www.instagram.com/toiletclub/) DJ (https://www.instagram.com/djx/)",
    { url: "https://linktr.ee/toiletclub" },
  );
  const other = page("(https://www.instagram.com/toilet_other/)", {
    url: "https://other.it/",
  });
  const unread = page("(https://www.instagram.com/toiletparty/)", {
    url: "https://linktr.ee/toiletclub",
    opened: false,
  });
  assert.deepEqual(linksInPages(block, [linktree, other, unread], ["Toilet"]), [
    { kind: "instagram", url: "https://www.instagram.com/toiletclub/" },
    { kind: "website", url: "https://linktr.ee/toiletclub" },
  ]);
  // An Instagram link the agent only wrote is not used.
  const written = "name: Toilet\nsources: https://www.instagram.com/toilet/";
  assert.deepEqual(linksInPages(written, [], ["Toilet"]), []);
});

test("Telegram channels are written in lower case, so each is kept once", () => {
  assert.equal(
    profileOf("https://t.me/HotDogClubMilano")?.url,
    "https://t.me/hotdogclubmilano",
  );
});

test("a name made only of common words ties no link", () => {
  const urls = ["https://www.instagram.com/discoparty_roma/"];
  assert.deepEqual(eventLinks(urls, ["Disco Party"]), []);
  assert.deepEqual(eventLinks(urls, ["Night"]), []);
});
