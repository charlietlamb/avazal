import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  DomainHealth,
  HealthItem,
  hasCapability,
  SendVerdict,
  scopesFor,
} from "../src/deliverability";

const GMAIL = "https://www.googleapis.com/auth/gmail.modify";
const POSTMASTER_DOMAIN = "https://www.googleapis.com/auth/postmaster.domain";
const POSTMASTER_TRAFFIC =
  "https://www.googleapis.com/auth/postmaster.traffic.readonly";

describe("health schemas", () => {
  test("a domain health round-trips through its wire encoding", () => {
    const health = {
      domain: "fund.example",
      state: "action",
      checkedAt: "2026-10-19T09:00:00.000Z",
      warmUp: true,
      ramps: [
        {
          mailbox: "ana@fund.example",
          week: 2,
          weeks: 6,
          sentToday: 5,
          limitToday: 24,
          held: false,
          nextIncrease: { on: "2026-10-26T09:00:00.000Z", perDay: 29 },
          endsOn: "2026-11-30T09:00:00.000Z",
        },
      ],
      suppressed: [
        {
          address: "gone@outlook.example",
          mailbox: "ana@fund.example",
          suppressedAt: "2026-10-18T10:00:00.000Z",
        },
      ],
      items: [
        {
          id: "dkim",
          state: "action",
          title: "DKIM",
          detail: "No DKIM key published",
          evidence: "No TXT record at google._domainkey.fund.example",
          fix: {
            summary: "Generate a key in the Admin console and publish it",
            record: {
              type: "TXT",
              host: "google._domainkey.fund.example",
              value: "v=DKIM1; k=rsa; p=…",
            },
          },
        },
      ],
    };
    const decoded = Schema.decodeUnknownSync(DomainHealth)(health);
    expect(decoded.checkedAt).toEqual(new Date("2026-10-19T09:00:00.000Z"));
    expect(decoded.ramps[0]?.nextIncrease?.on).toEqual(
      new Date("2026-10-26T09:00:00.000Z")
    );
    const encoded: unknown = Schema.encodeSync(DomainHealth)(decoded);
    expect(encoded).toEqual(health);
  });

  test("rejects an unknown state", () => {
    const result = Schema.decodeUnknownEither(HealthItem)({
      id: "spf",
      state: "excellent",
      title: "SPF",
      detail: "",
      evidence: "",
    });
    expect(Either.isLeft(result)).toBe(true);
  });

  test("a verdict is its blocks and warnings", () => {
    expect(
      Schema.decodeUnknownSync(SendVerdict)({ blocks: [], warnings: [] })
    ).toEqual({ blocks: [], warnings: [] });
  });
});

describe("capabilities", () => {
  test("mail asks for identity and Gmail only", () => {
    expect(scopesFor(["mail"])).toEqual(["openid", "email", GMAIL]);
  });

  test("mail and postmaster ask for the union without duplicates", () => {
    expect(scopesFor(["mail", "postmaster", "mail"])).toEqual([
      "openid",
      "email",
      GMAIL,
      POSTMASTER_DOMAIN,
      POSTMASTER_TRAFFIC,
    ]);
  });

  test("reads comma or space joined grants", () => {
    const granted = `openid,https://www.googleapis.com/auth/userinfo.email,${GMAIL}`;
    expect(hasCapability(granted, "mail")).toBe(true);
    expect(hasCapability(granted, "postmaster")).toBe(false);
    expect(
      hasCapability(
        `${GMAIL} ${POSTMASTER_DOMAIN} ${POSTMASTER_TRAFFIC}`,
        "postmaster"
      )
    ).toBe(true);
  });

  test("a partial postmaster grant is not the capability", () => {
    expect(hasCapability(`${GMAIL},${POSTMASTER_DOMAIN}`, "postmaster")).toBe(
      false
    );
    expect(hasCapability(null, "mail")).toBe(false);
  });
});
