import { describe, expect, test } from "bun:test";
import { residualCandidates } from "./review";
import {
  clean,
  expectGone,
  releaseCheck,
  scrubber,
  secretDropped,
} from "./test-fixtures";
import { NOT_HOSTS } from "./verify";
import { DELEGATED_TLDS, FILE_ENDINGS } from "./words";

const IANA_VERSION = /^# Version (\d{10}), Last Updated /u;
const ZWSP = "\u200B";
const SOFT_HYPHEN = "\u00AD";

describe("vendored IANA root zone", () => {
  test("is dated and complete enough to trust", () => {
    const head = Bun.file(new URL("iana-tlds.txt", import.meta.url));
    return head.text().then((content) => {
      expect(content.split("\n")[0]).toMatch(IANA_VERSION);
      expect(DELEGATED_TLDS.size).toBeGreaterThan(1000);
      for (const tld of ["com", "java", "sh", "io", "dev", "app", "zip"]) {
        expect(DELEGATED_TLDS.has(tld)).toBe(true);
      }
    });
  });

  test("no exempt file ending is a delegated TLD, in either layer", () => {
    expect([...FILE_ENDINGS].filter((end) => DELEGATED_TLDS.has(end))).toEqual(
      []
    );
    expect([...NOT_HOSTS].filter((end) => DELEGATED_TLDS.has(end))).toEqual([]);
    expect(FILE_ENDINGS).toEqual(NOT_HOSTS);
  });
});

describe("hosts fail closed", () => {
  test("delegated, internal, Unicode-dot, bracketed, spaced and punycode hosts", () => {
    for (const [probe, leaked] of [
      ["relayname.java", "relayname"],
      ["db01.sql", "db01"],
      ["db01.prod2", "prod2"],
      ["acme\u3002com", "acme"],
      ["acme\uFF0Ecom", "acme"],
      ["acme\u2024com", "acme"],
      ["acme[.]com", "acme"],
      ["acme(.)com", "acme"],
      ["acme . com", "acme"],
      ["xn--bcher-kva.example", "bcher"],
      [`acme${ZWSP}.com`, "acme"],
    ] as const) {
      expect(releaseCheck(`reach ${probe} now`)).not.toEqual([]);
      expectGone(`reach ${probe} now`, [leaked]);
    }
  });

  test("only path-qualified names with a non-delegated ending are kept", () => {
    expect(clean("see src/scrub.ts and ./package.json")).toBe(
      "see src/scrub.ts and ./package.json"
    );
    for (const bare of ["scrub.ts", "schema.sql", "Main.java"]) {
      expect(clean(`see ${bare}`)).toBe("see [domain]");
    }
    expect(clean("see src/Main.java")).toBe("see src/[domain]");
  });
});

describe("addresses", () => {
  test("dotted MACs, partial and spaced IPs", () => {
    for (const [probe, leaked] of [
      ["aaaa.bbbb.cccc", "aaaa"],
      ["001a.2b3c.4d5e", "2b3c"],
      ["10.0.12", "10.0"],
      ["10 . 0 . 0 . 12", "12"],
      ["10. 0. 0. 12", "12"],
    ] as const) {
      expect(releaseCheck(`host ${probe} up`)).not.toEqual([]);
      expectGone(`host ${probe} up`, [leaked]);
    }
  });

  test("seven-character team ids", () => {
    expect(releaseCheck("team T01ABCD")).toContain("slack-id");
    expectGone("team T01ABCD", ["T01ABCD"]);
  });
});

describe("secret cues", () => {
  test("spelled, abbreviated, leetspeak and hidden-character cues drop the message", () => {
    for (const probe of [
      "pass hunter2",
      "the pass word is tangerine",
      "passw0rd tangerine",
      "p4ssword: tangerine",
      "pswd tangerine",
      "psw tangerine",
      "p/w tangerine",
      "key hunter2",
      "cred tangerine",
      "logged in with tangerine",
      "signed in as admin with tangerine",
      "oauth hunter2",
      "cookie tangerine",
      "session id tangerine",
      "mot de passe: tangerine",
      "contraseña tangerine",
      "kennwort tangerine",
      `pass${ZWSP}word tangerine`,
      `pass${SOFT_HYPHEN}word tangerine`,
      "p a s s w o r d tangerine",
      "pa-ss-word tangerine",
    ]) {
      expect(releaseCheck(probe)).toContain("secret-context");
      expect(releaseCheck(scrubber().scrub(probe))).toContain("secret-context");
    }
  });

  test("account/secret pairs and cue-less short codes", () => {
    for (const probe of [
      "admin/hunter2",
      "admin:hunter2",
      "root / hunter2",
      "user admin hunter2",
      "code is 482913",
      "card ending 4242",
      "last four 4242",
    ]) {
      expect(releaseCheck(probe)).toContain("secret-context");
      expect(releaseCheck(scrubber().scrub(probe))).toContain("secret-context");
    }
  });

  test("the scrubber redacts values near the new cues", () => {
    expect(secretDropped(`pass${ZWSP}word tangerine`, ["tangerine"])).toBe(
      "password [redacted]"
    );
    secretDropped("cookie tangerine", ["tangerine"]);
    secretDropped("mot de passe: tangerine", ["tangerine"]);
  });
});

describe("names after normalisation", () => {
  test("hidden characters, homoglyphs, spelled-out and joined names drop", () => {
    for (const [probe, category, leaked] of [
      [`ask Da${ZWSP}na Whit${ZWSP}field`, "name", "field"],
      ["ask D\u0430na Whitfield", "name", "Whitfield"],
      ["Wh\u0456tfield said", "name", "tfield"],
      ["call glo-bex", "place", "bex"],
      ["call G l o b e x", "place", "b e x"],
      ["see alerts-billing", "channel-name", "alerts-billing"],
    ] as const) {
      expect(releaseCheck(probe)).toContain(category);
      const out = scrubber().scrub(probe);
      expect(
        releaseCheck(out).includes(category) || !out.includes(leaked)
      ).toBe(true);
    }
    expectGone(`ask Da${ZWSP}na Whitfield`, ["Dana", "Whitfield"]);
  });
});

describe("review", () => {
  test("lists environment or account words followed by is, = or :", () => {
    const found = residualCandidates(
      ["staging is tangerine now", "wifi: orchard guest", "prod = blue"],
      new Set()
    );
    expect(
      found["environment or account words followed by is, = or :"].map(
        ([fragment]) => fragment
      )
    ).toEqual([
      "staging is tangerine now",
      "wifi: orchard guest",
      "prod = blue",
    ]);
  });
});
