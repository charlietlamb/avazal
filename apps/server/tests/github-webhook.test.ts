import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  githubDeliveryFacts,
  githubSignatureMatches,
} from "../src/routes/webhooks/github-delivery";

const encoder = new TextEncoder();
const headers = {
  "x-github-delivery": "e15d4023-9ea1-409f-9030-71ca4957d4f4",
  "x-github-event": "pull_request",
};

test("GitHub HMAC authenticates the exact bytes before parsing", () => {
  const body = encoder.encode('{"title":"Café"}\n');
  const signature = `sha256=${createHmac("sha256", "invalid").update(body).digest("hex")}`;
  expect(githubSignatureMatches("fixture", body, signature)).toBe(false);
  const signed = `sha256=${createHmac("sha256", "fixture").update(body).digest("hex")}`;
  expect(githubSignatureMatches("fixture", body, signed)).toBe(true);
  expect(githubSignatureMatches("fixture", body.subarray(0, -1), signed)).toBe(
    false
  );
  expect(githubSignatureMatches("fixture", body, "sha256=abcd")).toBe(false);
});

test("GitHub PR delivery keeps merge evidence and drops private prose", () => {
  const body = encoder.encode(
    JSON.stringify({
      action: "closed",
      installation: { id: 42 },
      repository: { id: 55, description: "private description" },
      pull_request: {
        id: 100,
        number: 12,
        state: "closed",
        merged: true,
        merged_at: "2026-11-19T00:01:00Z",
        merge_commit_sha: "merge-sha",
        head: { ref: "feature", sha: "head-sha", repo: { id: 55 } },
        base: { ref: "main", repo: { id: 55 } },
        body: "private description",
      },
    })
  );
  const delivery = githubDeliveryFacts(headers, body);
  expect(delivery).toMatchObject({
    id: headers["x-github-delivery"],
    installationId: "42",
    repositoryId: "55",
    facts: {
      action: "closed",
      pullRequest: { id: 100, merged: true, base: { ref: "main" } },
    },
  });
  expect(JSON.stringify(delivery)).not.toContain("private description");
  expect(
    githubDeliveryFacts({ ...headers, "x-github-delivery": "bad" }, body)
  ).toBeNull();
  expect(githubDeliveryFacts(headers, encoder.encode("{}"))).toBeNull();
});
