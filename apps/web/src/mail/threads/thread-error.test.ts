import { describe, expect, test } from "bun:test";
import { gmailSearchUrl, threadErrorCopy } from "@/mail/threads/thread-error";

describe("threadErrorCopy", () => {
  test("a gateway timeout blames Gmail", () => {
    expect(
      threadErrorCopy({
        _tag: "ServerUnreachable",
        message: null,
        traceId: null,
      })
    ).toEqual({
      action: "retry",
      description: "Gmail didn't respond. Check your connection and try again.",
      title: "Couldn't load this thread",
    });
  });

  test("a network failure points at the connection", () => {
    expect(
      threadErrorCopy({ _tag: "Network", message: null, traceId: null })
        .description
    ).toBe("Can't reach Avazal. Check your connection and try again.");
  });
});

test("gmailSearchUrl searches the subject in the right account", () => {
  expect(gmailSearchUrl("charlie@avazal.com", "Renewal pricing")).toBe(
    "https://mail.google.com/mail/?authuser=charlie%40avazal.com#search/subject%3A%22Renewal%20pricing%22"
  );
});
