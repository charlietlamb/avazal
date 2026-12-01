import { describe, expect, test } from "bun:test";
import { isOwnApp } from "../../src/repositories/ambient/chat-arrivals";

const row = {
  appExternalId: "A0DEPLOY",
  authorExternalId: "U0DEPLOY",
  botUserId: "U0AVAZAL",
  memberKind: "bot",
  ownAppId: null,
};

describe("isOwnApp", () => {
  test.each([
    ["a person's own message", { appExternalId: null }, false],
    ["another bot", {}, false],
    ["Avazal's bot user", { authorExternalId: "U0AVAZAL" }, true],
    ["an app posting as a person", { memberKind: "teammate" }, true],
    ["an unsynced bot", { memberKind: null }, false],
    [
      "a webhook with no author",
      { authorExternalId: null, memberKind: null },
      false,
    ],
    ["the known own app", { ownAppId: "A0DEPLOY" }, true],
    ["another app when the own app is known", { ownAppId: "A0AVAZAL" }, false],
  ] as const)("%s", (_name, overrides, expected) => {
    expect(isOwnApp({ ...row, ...overrides })).toBe(expected);
  });
});
