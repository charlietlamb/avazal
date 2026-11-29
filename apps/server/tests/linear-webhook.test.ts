import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  completedIssue,
  isLinearRevocation,
  linearDeliveryFacts,
} from "../src/routes/webhooks/linear-delivery";
import { hmacSha256Matches } from "../src/routes/webhooks/signed-body";

const encoder = new TextEncoder();
const NOW = Date.parse("2026-11-22T12:00:00Z");
const headers = { "linear-delivery": "5f2c1a3e-8b7d-4c1e-9a2b-3c4d5e6f7a8b" };
const bodyOf = (payload: Record<string, unknown>) =>
  encoder.encode(
    JSON.stringify({
      organizationId: "org-linear",
      webhookTimestamp: NOW,
      ...payload,
    })
  );

test("Linear signatures cover the exact body bytes", () => {
  const body = bodyOf({ type: "Issue", action: "update", data: { id: "i1" } });
  const signature = createHmac("sha256", "fixture").update(body).digest("hex");
  expect(hmacSha256Matches("fixture", body, signature)).toBe(true);
  expect(hmacSha256Matches("other", body, signature)).toBe(false);
  expect(hmacSha256Matches("fixture", body.subarray(1), signature)).toBe(false);
  expect(hmacSha256Matches("fixture", body, undefined)).toBe(false);
  expect(hmacSha256Matches("fixture", body, "abcd")).toBe(false);
});

test("Linear deliveries keep ids only and point comments at their issue", () => {
  expect(
    linearDeliveryFacts(
      headers,
      bodyOf({
        type: "Issue",
        action: "update",
        data: { id: "i1", title: "private title" },
      }),
      NOW
    )
  ).toEqual({
    id: headers["linear-delivery"],
    linearOrganizationId: "org-linear",
    type: "Issue",
    action: "update",
    entityId: "i1",
    issueId: "i1",
  });
  expect(
    linearDeliveryFacts(
      headers,
      bodyOf({
        type: "Comment",
        action: "create",
        data: { id: "c1", issueId: "i1" },
      }),
      NOW
    )
  ).toMatchObject({ entityId: "c1", issueId: "i1" });
});

test("Linear deliveries outside the replay window or malformed are refused", () => {
  const body = bodyOf({ type: "Issue", action: "update", data: { id: "i1" } });
  expect(linearDeliveryFacts(headers, body, NOW + 61_000)).toBeNull();
  expect(linearDeliveryFacts(headers, body, NOW - 61_000)).toBeNull();
  expect(
    linearDeliveryFacts({ "linear-delivery": "bad" }, body, NOW)
  ).toBeNull();
  expect(linearDeliveryFacts(headers, encoder.encode("{}"), NOW)).toBeNull();
});

test("an OAuthApp revoked delivery disconnects the workspace", () => {
  const delivery = linearDeliveryFacts(
    headers,
    bodyOf({ type: "OAuthApp", action: "revoked" }),
    NOW
  );
  expect(delivery && isLinearRevocation(delivery)).toBe(true);
  expect(isLinearRevocation({ type: "Issue", action: "revoked" })).toBe(false);
});

test("a completed issue update yields its id and title, nothing else does", () => {
  const completed = (
    data: Record<string, unknown>,
    action = "update",
    updatedFrom: Record<string, unknown> = { stateId: "state-started" }
  ) => completedIssue(bodyOf({ type: "Issue", action, data, updatedFrom }));
  expect(
    completed({ id: "i1", title: "Fix export", state: { type: "completed" } })
  ).toEqual({
    linearOrganizationId: "org-linear",
    issueId: "i1",
    title: "Fix export",
  });
  expect(completed({ id: "i1", state: { type: "started" } })).toBeNull();
  expect(completed({ id: "i1" })).toBeNull();
  expect(
    completed(
      { id: "i1", title: "Renamed", state: { type: "completed" } },
      "update",
      { title: "Fix export" }
    )
  ).toBeNull();
  expect(
    completed({ id: "i1", state: { type: "completed" } }, "update", {})
  ).toBeNull();
  expect(
    completed({ id: "i1", state: { type: "completed" } }, "remove")
  ).toBeNull();
  expect(
    completedIssue(
      bodyOf({
        type: "Comment",
        action: "update",
        data: { id: "c1", state: { type: "completed" } },
      })
    )
  ).toBeNull();
});
