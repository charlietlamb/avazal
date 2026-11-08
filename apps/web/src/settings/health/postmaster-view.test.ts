import { describe, expect, test } from "bun:test";
import type {
  DomainHealth,
  HealthItem,
} from "@avazal/schema/mail/sending/deliverability";
import {
  postmasterCopy,
  postmasterRow,
} from "@/settings/health/postmaster-view";

const postmasterItem: HealthItem = {
  id: "postmaster",
  state: "good",
  title: "Google Postmaster",
  detail: "",
  evidence: "",
};

const health = (postmaster: DomainHealth["postmaster"]): DomainHealth => ({
  domain: "fund.example",
  state: "good",
  warmUp: true,
  items: [postmasterItem],
  ramps: [],
  suppressed: [],
  checkedAt: new Date(0),
  ...(postmaster ? { postmaster } : {}),
});

const VERIFYING = {
  _tag: "Verifying",
  accountId: "macc_1",
  record: { type: "TXT", host: "fund.example", value: "token" },
} as const;

describe("postmasterRow", () => {
  test("shows the setup step until Google verifies, then the data row", () => {
    const tag = (postmaster: DomainHealth["postmaster"]) =>
      postmasterRow(health(postmaster))?._tag;
    expect([
      tag({ _tag: "NeedsPermission", accountId: "macc_1" }),
      tag({ _tag: "NotRegistered", accountId: "macc_1" }),
      tag({ _tag: "Forbidden", accountId: "macc_1", email: "a@fund.example" }),
      tag(VERIFYING),
      tag({ _tag: "Verified", accountId: "macc_1" }),
      tag(undefined),
    ]).toEqual(["Setup", "Setup", "Setup", "Setup", "Item", "Item"]);
  });

  test("is absent when the domain has no Postmaster at all", () => {
    expect(postmasterRow({ ...health(undefined), items: [] })).toBeUndefined();
  });
});

describe("postmasterCopy", () => {
  test("names the next action for each pending step", () => {
    expect([
      postmasterCopy({ _tag: "NeedsPermission", accountId: "macc_1" }).action,
      postmasterCopy({ _tag: "NotRegistered", accountId: "macc_1" }).action,
      postmasterCopy(VERIFYING).action,
      postmasterCopy({
        _tag: "Forbidden",
        accountId: "macc_1",
        email: "a@fund.example",
      }).action,
    ]).toEqual([
      "Give access",
      "Set up Postmaster",
      "Check now",
      "Check again",
    ]);
  });
});
