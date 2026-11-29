import { describe, expect, test } from "bun:test";
import type { AccessRequest } from "@avazal/schema/access/requests";
import { UserId } from "@avazal/schema/principal";
import { DateTime } from "effect";
import {
  referralOf,
  requestStage,
} from "@/components/auth/request-access/request-stage";

const NOW = DateTime.unsafeMake("2026-11-29T12:00:00Z");

const requested = (
  createdAt: string,
  status: AccessRequest["status"] = "pending"
): AccessRequest => ({
  id: "areq_1",
  email: "lena@mintlify.com",
  status,
  createdAt: DateTime.unsafeMake(createdAt),
});

describe("requestStage", () => {
  test("shows the form until a request exists", () => {
    expect(requestStage(null, NOW)).toBe("form");
  });

  test("a pending request reads sent for a day, then not yet", () => {
    expect(requestStage(requested("2026-11-29T11:59:00Z"), NOW)).toBe("sent");
    expect(requestStage(requested("2026-11-28T12:00:01Z"), NOW)).toBe("sent");
    expect(requestStage(requested("2026-11-28T12:00:00Z"), NOW)).toBe("notYet");
  });

  test("an approved request reads approved however old", () => {
    expect(
      requestStage(requested("2026-11-01T00:00:00Z", "approved"), NOW)
    ).toBe("approved");
  });
});

describe("referralOf", () => {
  test("reads via and from into the request's referral fields", () => {
    expect(referralOf("?via=usr_charlie&from=lst_onboarding")).toEqual({
      referrerUserId: UserId.make("usr_charlie"),
      sourceObjectId: "lst_onboarding",
    });
  });

  test("keeps whichever half is present", () => {
    expect(referralOf("?from=lst_onboarding")).toEqual({
      referrerUserId: undefined,
      sourceObjectId: "lst_onboarding",
    });
  });

  test("a bad half never drops the good one", () => {
    expect(referralOf("?via=%20&from=lst_onboarding")).toEqual({
      referrerUserId: undefined,
      sourceObjectId: "lst_onboarding",
    });
    expect(referralOf("?via=usr_charlie&from=%20")).toEqual({
      referrerUserId: UserId.make("usr_charlie"),
      sourceObjectId: undefined,
    });
  });

  test("is empty without a referral or with a blank one", () => {
    expect(referralOf("")).toEqual({});
    expect(referralOf("?tab=home")).toEqual({
      referrerUserId: undefined,
      sourceObjectId: undefined,
    });
    expect(referralOf("?from=%20%20")).toEqual({});
  });
});
