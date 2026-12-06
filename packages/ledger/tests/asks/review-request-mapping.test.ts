import { describe, expect, test } from "bun:test";
import opened from "../sources/github/fixtures/pull_request.opened.json";
import { mapped } from "../sources/github/github-map";

const requested = (action: string, reviewer: { login: string; type: string }) =>
  mapped("pull_request", {
    ...opened,
    action,
    requested_reviewer: reviewer,
  });

const grace = { login: "grace", type: "User" };

describe("review request mapping", () => {
  test("a review request names its reviewer as an actor key and keys by reviewer", () => {
    const [draft] = requested("review_requested", grace);
    expect(draft?.eventKey).toBe(
      "pr:acme/shop:12:review_requested:github:user:grace:2026-12-01T09:00:00Z"
    );
    expect(draft?.event).toMatchObject({
      type: "github.pull_request.review_requested",
      actor: "github:user:ada",
      data: { requestedReviewer: "github:user:grace" },
    });
  });

  test("two reviewers requested together get distinct keys", () => {
    const [bo] = requested("review_requested", { login: "bo", type: "User" });
    const [first] = requested("review_requested", grace);
    expect(bo?.eventKey).not.toBe(first?.eventKey);
  });

  test("a removed review request maps to its own type with the reviewer", () => {
    const [draft] = requested("review_request_removed", {
      login: "copilot",
      type: "Bot",
    });
    expect(draft?.event).toMatchObject({
      type: "github.pull_request.review_request_removed",
      data: { requestedReviewer: "github:bot:copilot" },
    });
  });
});
