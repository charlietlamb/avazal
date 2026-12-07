import { describe, expect, test } from "bun:test";
import { nameSignal } from "../../src/identity/match/name-match";
import { normalEmail, pairScore } from "../../src/identity/match/pair-score";
import {
  photoDistance,
  photoPrint,
} from "../../src/identity/match/photo-print";
import { customPhotoUrl } from "../../src/identity/match/photo-url";
import { identicon, jpg, letterAvatar, png, portrait } from "./images";

const hashOf = (bytes: Uint8Array) => {
  const print = photoPrint(bytes);
  return print?.kind === "custom" ? print.hash : undefined;
};

describe("profile photo", () => {
  test("a photo gets a hash that survives resizing and recompression", () => {
    const original = hashOf(png(256, portrait(1)));
    const smaller = hashOf(
      jpg(72, (x, y) => portrait(1)(x * (256 / 72), y * (256 / 72)))
    );
    expect(original).toBeDefined();
    expect(smaller).toBeDefined();
    expect(photoDistance(original ?? "", smaller ?? "")).toBeLessThanOrEqual(6);
  });

  test("different photos are far apart", () => {
    const one = hashOf(png(128, portrait(1))) ?? "";
    const two = hashOf(png(128, portrait(4))) ?? "";
    expect(photoDistance(one, two)).toBeGreaterThan(10);
  });

  test("GitHub identicons, letter avatars and flat fills count as generic", () => {
    expect(photoPrint(identicon(420))).toEqual({ kind: "generic" });
    expect(photoPrint(letterAvatar(192))).toEqual({ kind: "generic" });
    expect(photoPrint(png(64, () => [200, 200, 200]))).toEqual({
      kind: "generic",
    });
  });

  test("bytes that are not an image have no print", () => {
    expect(photoPrint(new TextEncoder().encode("<svg/>"))).toBeUndefined();
    expect(photoPrint(new Uint8Array([0x89, 0x50, 1, 2]))).toBeUndefined();
  });

  test("only custom photos on each provider's avatar host are read", () => {
    expect(
      customPhotoUrl("slack", "https://avatars.slack-edge.com/2024/a_72.jpg")
    ).toBe("https://avatars.slack-edge.com/2024/a_72.jpg");
    expect(
      customPhotoUrl(
        "slack",
        "https://a.slack-edge.com/80588/img/avatars/ava_0010-72.png"
      )
    ).toBeUndefined();
    expect(
      customPhotoUrl("slack", "https://secure.gravatar.com/avatar/x?d=mm")
    ).toBeUndefined();
    expect(
      customPhotoUrl("github", "https://avatars.githubusercontent.com/u/1?v=4")
    ).toBe("https://avatars.githubusercontent.com/u/1?v=4&s=96");
    expect(
      customPhotoUrl("github", "http://avatars.githubusercontent.com/u/1")
    ).toBeUndefined();
    expect(
      customPhotoUrl("github", "https://evil.example/u/1")
    ).toBeUndefined();
    expect(customPhotoUrl("github", "not a url")).toBeUndefined();
  });
});

describe("names", () => {
  test.each([
    [["John"], ["johnyeocx"], "nameprefix"],
    [["Ayush"], ["ay-rod", "Ayush Rodrigues"], "firstname"],
    [["Owen"], ["og2701", "Owen Gray"], "firstname"],
    [["Owen Gray"], ["og2701"], "initials"],
    [["José Núñez"], ["jose nunez"], "fullname"],
    [["Tanvir Ahmed"], ["SirTenzin"], undefined],
    [["Al"], ["alex"], undefined],
    [["Charlie Lamb"], ["charlietlamb"], "handle"],
    [["Owen Gray"], ["owengray"], "handle"],
    [["Owen Gray"], ["owenxygray"], "nameprefix"],
    [["John Yeo"], ["johnyeocx"], "handle"],
    [["John Yeo"], ["johnyeoabc"], "nameprefix"],
  ] as const)("%p and %p → %p", (left, right, signal) => {
    expect(nameSignal(left, right)).toBe(signal);
  });
});

describe("pair score", () => {
  const slack = (names: string[], extra = {}) => ({
    actor: "slack:user:T1:U1",
    emails: [],
    names,
    ...extra,
  });
  const github = (names: string[], extra = {}) => ({
    actor: "github:user:someone",
    emails: [],
    names,
    ...extra,
  });

  test("a full name or a login spelling it is only a suggestion", () => {
    expect(pairScore(slack(["John Yeo"]), github(["John Yeo"]))).toEqual({
      confidence: 0.6,
      signals: ["fullname"],
    });
    expect(
      pairScore(slack(["Charlie Lamb"]), github(["charlietlamb"]))
    ).toEqual({ confidence: 0.6, signals: ["handle"] });
  });

  test("a first name alone is no match", () => {
    expect(pairScore(slack(["John"]), github(["John Yeo"]))).toBeUndefined();
  });

  test("the same email is enough on its own", () => {
    expect(
      pairScore(
        slack([], { emails: ["a@x.dev"] }),
        github([], { emails: ["a@x.dev"] })
      )
    ).toEqual({ confidence: 0.95, signals: ["email"] });
  });

  test("the same photo with a matching name links", () => {
    const score = pairScore(
      slack(["John"], { photo: "ffff0000ffff0000" }),
      github(["johnyeocx"], { photo: "ffff0000ffff0001" })
    );
    expect(score?.signals).toEqual(["photo", "nameprefix"]);
    expect(score?.confidence).toBeGreaterThanOrEqual(0.9);
  });

  test("a similar photo alone is only a suggestion", () => {
    expect(
      pairScore(
        slack(["Tanvir"], { photo: "00ff00ff00ff00ff" }),
        github(["x"], { photo: "00ff00ff00ff0000" })
      )
    ).toEqual({ confidence: 0.6, signals: ["nearphoto"] });
  });

  test("two accounts from the same tool are never paired", () => {
    expect(
      pairScore(slack([], { emails: ["a@x.dev"] }), {
        ...slack([], { emails: ["a@x.dev"] }),
        actor: "slack:user:T1:U2",
      })
    ).toBeUndefined();
  });

  test("GitHub noreply addresses are not emails", () => {
    expect(normalEmail("1+me@users.noreply.github.com")).toBeUndefined();
    expect(normalEmail(" Me@X.dev ")).toBe("me@x.dev");
  });
});
