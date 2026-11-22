import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { Option } from "effect";
import { decideLink, fuzzyKinds, linkable } from "../src/domain/links/decide";
import { explicitReferences } from "../src/domain/links/explicit";
import { messageObject, messageOf } from "../src/domain/links/message-object";
import { label } from "./label-fixture";

const self: ObjectRef = {
  _tag: "Avazal",
  id: "chcv_support" as ObjectId,
  message: "1.0001",
  thread: null,
};

const teams = { workspace: "acme", keys: new Set(["ENG", "DATA"]) };

const targets = (text: string, urls: readonly string[] = []) =>
  explicitReferences({ self, teams, text, urls }).map(({ basis, to }) => [
    basis,
    to._tag,
  ]);

describe("explicit references", () => {
  test.each([
    [
      "a known issue key",
      "Any news on ENG-412?",
      [],
      [["issue_key", "LinearIssue"]],
    ],
    ["an unknown team prefix", "Is FOO-7 still open?", [], []],
    [
      "a key-shaped word that isn't a key",
      "We moved to HTTP-2 and UTF-8",
      [],
      [],
    ],
    ["a lowercase key", "eng-412 again", [], []],
    [
      "a Linear URL",
      "See this",
      ["https://linear.app/acme/issue/DATA-9/export-hangs"],
      [["url", "LinearIssue"]],
    ],
    [
      "a Gmail thread URL",
      "Same as the email",
      [
        "https://mail.google.com/mail/u/0/#inbox/FMfcgzQXJWDsKmlPqlKcxrwmrhVnnbcd",
      ],
      [["url", "MailThread"]],
    ],
    ["an unrelated URL", "Docs", ["https://example.com/page"], []],
  ] as const)("%s", (_name, text, urls, expected) => {
    expect(targets(text, urls)).toEqual(expected.map((pair) => [...pair]));
  });

  test("a URL and a key for the same issue link once", () => {
    expect(
      targets("DATA-9 is this one", ["https://linear.app/acme/issue/DATA-9/x"])
    ).toEqual([["url", "LinearIssue"]]);
  });

  test("without known teams, bare keys never link", () => {
    expect(
      explicitReferences({ self, teams: null, text: "ENG-412", urls: [] })
    ).toEqual([]);
  });

  test("a message never links to itself", () => {
    expect(
      explicitReferences({
        self: messageObject({
          source: "chat",
          conversationId: "chcv_a",
          id: "1.0",
        }),
        teams,
        text: "",
        urls: [],
      })
    ).toEqual([]);
  });

  test("message refs round-trip and mail threads keep their source", () => {
    const chat = {
      source: "chat",
      conversationId: "chcv_a",
      id: "1.0",
    } as const;
    const mail = {
      source: "mail",
      conversationId: "mthr_a",
      id: "m1",
    } as const;
    expect(messageOf(messageObject(chat))).toEqual(chat);
    expect(messageOf(messageObject(mail))).toEqual(mail);
  });
});

describe("fuzzy tier", () => {
  test.each([
    ["a bug looks for duplicates", label({}), ["duplicate"]],
    [
      "a question looks for what it answers",
      label({ type: "question" }),
      ["answers"],
    ],
    [
      "a request looks for what it answers",
      label({ type: "request" }),
      ["answers"],
    ],
    ["other never asks the model", label({ type: "other" }), []],
    ["a rule label never asks the model", label({ source: "rule" }), []],
    ["a fallback never asks the model", label({ source: "fallback" }), []],
  ] as const)("%s", (_name, given, kinds) => {
    expect(fuzzyKinds(given)).toEqual([...kinds]);
  });

  test("R5: a fallback label never links at all", () => {
    expect(linkable(label({ source: "fallback" }))).toBe(false);
    expect(linkable(label({ source: "rule" }))).toBe(true);
  });

  test("only 0.9 or more links; no answer never links", () => {
    expect(decideLink(Option.some(Probability.make(0.9)))).toEqual(
      Option.some(Probability.make(0.9))
    );
    expect(decideLink(Option.some(Probability.make(0.89)))).toEqual(
      Option.none()
    );
    expect(decideLink(Option.none())).toEqual(Option.none());
  });
});
