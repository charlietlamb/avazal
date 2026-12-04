import { describe, expect, test } from "bun:test";
import {
  type AgentIdentity,
  AgentIdentityId,
  DEFAULT_MODEL,
  type IdentityTransfer,
} from "./identity";
import { transferNotices } from "./transfer-notice";

const at = new Date(4000);

const identity = (
  transfer: IdentityTransfer | null,
  ownerUserId = "u_heir"
): AgentIdentity =>
  ({
    ...DEFAULT_MODEL,
    scope: "org",
    id: AgentIdentityId.make("agid_triage"),
    name: "Triage",
    ownerUserId,
    transfer,
  }) as AgentIdentity;

describe("transferNotices", () => {
  test("tells the admin who removed the owner, once per transfer", () => {
    const [notice] = transferNotices(
      [identity({ fromName: "Sam", byNewOwner: true, at })],
      "u_heir"
    );
    expect(notice).toMatchObject({
      id: "identity:agid_triage:transferred:4000",
      reason: "agent",
      title: "Triage now belongs to you",
      body: "You removed Sam, so their org identity moved to you. Sam’s keys for it were revoked. Mint new ones to keep scripts posting.",
      path: "/w/settings/agents",
      at,
    });
  });

  test("says the owner left when someone else removed them", () => {
    const [notice] = transferNotices(
      [identity({ fromName: "Sam", byNewOwner: false, at })],
      "u_heir"
    );
    expect(notice?.body.startsWith("Sam left, so")).toBe(true);
  });

  test("only the current owner of a transferred identity hears about it", () => {
    const transfer = { fromName: "Sam", byNewOwner: true, at };
    expect(
      transferNotices([identity(null), identity(transfer, "u_other")], "u_heir")
    ).toEqual([]);
  });
});
