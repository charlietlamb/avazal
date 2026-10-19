import { describe, expect, test } from "bun:test";
import type { DomainHealth, HealthItem } from "@avazal/schema/deliverability";
import { postmasterCopy, visibleItems } from "@/settings/postmaster-view";

const item = (id: HealthItem["id"]): HealthItem => ({
  id,
  state: "not_applicable",
  title: id,
  detail: "",
  evidence: "",
});

const health = (postmaster: DomainHealth["postmaster"]): DomainHealth => ({
  domain: "fund.example",
  state: "good",
  items: [item("spf"), item("postmaster")],
  ramps: [],
  suppressed: [],
  checkedAt: new Date(0),
  ...(postmaster ? { postmaster } : {}),
});

describe("visibleItems", () => {
  test("the card stands in for the Postmaster row until verification starts", () => {
    const ids = (postmaster: DomainHealth["postmaster"]) =>
      visibleItems(health(postmaster)).map(({ id }) => id);
    expect([
      ids({ _tag: "NeedsPermission", accountId: "macc_1" }),
      ids({ _tag: "NotRegistered", accountId: "macc_1" }),
      ids({ _tag: "Forbidden", accountId: "macc_1", email: "a@fund.example" }),
      ids({
        _tag: "Verifying",
        accountId: "macc_1",
        record: { type: "TXT", host: "fund.example", value: "token" },
      }),
      ids({ _tag: "Verified", accountId: "macc_1" }),
      ids(undefined),
    ]).toEqual([
      ["spf"],
      ["spf"],
      ["spf"],
      ["spf", "postmaster"],
      ["spf", "postmaster"],
      ["spf", "postmaster"],
    ]);
  });
});

describe("postmasterCopy", () => {
  test("names the next action, and says nothing once verified", () => {
    expect([
      postmasterCopy({ _tag: "NeedsPermission", accountId: "macc_1" })?.action,
      postmasterCopy({ _tag: "NotRegistered", accountId: "macc_1" })?.action,
      postmasterCopy({
        _tag: "Verifying",
        accountId: "macc_1",
        record: { type: "TXT", host: "fund.example", value: "token" },
      })?.action,
      postmasterCopy({
        _tag: "Forbidden",
        accountId: "macc_1",
        email: "a@fund.example",
      })?.action,
      postmasterCopy({ _tag: "Verified", accountId: "macc_1" }),
    ]).toEqual([
      "Give access",
      "Set up Postmaster",
      "Check now",
      "Check again",
      undefined,
    ]);
  });
});
