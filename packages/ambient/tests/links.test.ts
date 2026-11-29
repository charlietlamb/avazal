import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { Option } from "effect";
import { decideLink, fuzzyChecks, linkable } from "../src/domain/links/decide";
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
  const channel = { direct: false, threadId: null };
  const reply = { direct: false, threadId: "0.9" };
  const dm = { direct: true, threadId: null };
  const root = label({
    type: "other",
    message: { source: "chat", conversationId: "chcv_a", id: "0.9" },
  });

  test.each([
    ["a bug looks for duplicates", label({}), channel, [["duplicate", null]]],
    [
      "a thread reply looks for the ask it answers, whatever its type",
      label({ type: "other" }),
      reply,
      [["answers", "0.9"]],
    ],
    [
      "a bug in a thread looks for duplicates and the ask it answers",
      label({}),
      reply,
      [
        ["duplicate", null],
        ["answers", "0.9"],
      ],
    ],
    [
      "a DM message looks for the ask it answers",
      label({ type: "other" }),
      dm,
      [["answers", null]],
    ],
    ["a thread root never answers its own thread", root, reply, []],
    [
      "a top-level channel message answers nothing",
      label({ type: "question" }),
      channel,
      [],
    ],
    ["a rule label never asks the model", label({ source: "rule" }), dm, []],
    ["a fallback never asks the model", label({ source: "fallback" }), dm, []],
  ] as const)("%s", (_name, given, place, checks) => {
    expect(fuzzyChecks(given, place)).toEqual(
      checks.map(([kind, threadId]) => ({ kind, threadId }))
    );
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
