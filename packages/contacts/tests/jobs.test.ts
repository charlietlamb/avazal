import { describe, expect, test } from "bun:test";
import type { MailAccountId } from "@avazal/mail/account";
import { contactDeduplicationId } from "../src/domain/jobs";

const accountId = "macc_1" as MailAccountId;

describe("contactDeduplicationId", () => {
  test("a later meeting projection is not deduplicated away", () => {
    const at = (iso: string) =>
      contactDeduplicationId({
        _tag: "ProjectMeetings",
        accountId,
        syncedAt: new Date(iso),
      });
    expect(at("2026-10-21T12:00:00Z")).not.toBe(at("2026-10-21T12:00:05Z"));
  });
});
