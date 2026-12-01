import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { AskReplyInput, AskUpdateInput } from "./asks";
import { NotificationCreate } from "./notifications";
import { RunCreateInput } from "./runs";

const id = "chcv_1@1.2";

describe("asks.update payload", () => {
  const decode = Schema.decodeUnknownEither(AskUpdateInput);

  test("needs until only when snoozing", () => {
    expect(Either.isLeft(decode({ id, mark: "snoozed" }))).toBe(true);
    expect(Either.isLeft(decode({ id, mark: "done", until: new Date() }))).toBe(
      true
    );
    expect(Either.isRight(decode({ id, mark: "done" }))).toBe(true);
  });

  test("needs mark, claimed or link", () => {
    expect(Either.isLeft(decode({ id }))).toBe(true);
  });

  test("claim signals by default", () => {
    expect(
      Schema.decodeUnknownSync(AskUpdateInput)({ id, claimed: true }).signal
    ).toBe(true);
  });

  test("link takes a Linear issue or a GitHub pull request and nothing else", () => {
    const link = (target: unknown) => decode({ id, link: target });
    expect(
      Either.isRight(
        link({
          _tag: "Issue",
          objectRef: {
            _tag: "LinearIssue",
            workspace: "acme",
            identifier: "ENG-123",
          },
        })
      )
    ).toBe(true);
    expect(
      Either.isRight(
        link({
          _tag: "PullRequest",
          url: "https://github.com/acme/api/pull/1284",
        })
      )
    ).toBe(true);
    expect(
      Either.isLeft(
        link({
          _tag: "Issue",
          objectRef: { _tag: "ChatMember", member: "U0ADA" },
        })
      )
    ).toBe(true);
  });

  test.each([
    "https://github.com.evil.test/acme/api/pull/1",
    "http://github.com/acme/api/pull/1",
    "https://github.com/acme/api/issues/1",
    "javascript:alert(1)//https://github.com/acme/api/pull/1",
    `https://github.com/acme/api/pull/1/${"x".repeat(2048)}`,
  ])("link refuses a forged pull request url %#", (url) => {
    expect(
      Either.isLeft(decode({ id, link: { _tag: "PullRequest", url } }))
    ).toBe(true);
  });
});

describe("runs.create and asks.reply payloads", () => {
  test("create needs an agent pick", () => {
    const decode = Schema.decodeUnknownEither(RunCreateInput);
    expect(Either.isRight(decode({ ask: id, agent: "avazal" }))).toBe(true);
    expect(Either.isLeft(decode({ ask: id }))).toBe(true);
  });

  test("reply needs a draft", () => {
    expect(
      Either.isLeft(Schema.decodeUnknownEither(AskReplyInput)({ id }))
    ).toBe(true);
  });
});

describe("notifications.create payload", () => {
  const decode = Schema.decodeUnknownEither(NotificationCreate);

  test("a reminder takes at, a notice takes template and who", () => {
    expect(
      Either.isRight(decode({ message: id, at: "2026-12-02T09:00:00Z" }))
    ).toBe(true);
    expect(
      Either.isRight(decode({ message: id, template: "fyi", who: "usr_1" }))
    ).toBe(true);
  });

  test("refuses both, neither, or a notice without who", () => {
    expect(
      Either.isLeft(
        decode({ message: id, at: "2026-12-02T09:00:00Z", template: "fyi" })
      )
    ).toBe(true);
    expect(Either.isLeft(decode({ message: id }))).toBe(true);
    expect(Either.isLeft(decode({ message: id, template: "fyi" }))).toBe(true);
  });
});
