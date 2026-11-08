import { describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import type {
  HealthItem,
  HealthState,
} from "@avazal/schema/mail/sending/deliverability";
import { Either } from "effect";
import { type DnsAnswer, lookupKey } from "../../src/domain/dns/dns";
import { DnsLookupFailed } from "../../src/domain/errors";
import {
  domainChecks,
  pendingLookups,
} from "../../src/domain/health/domain-checks";

type Zone = Readonly<Record<string, readonly string[]>>;

const resolveAll = (domain: string, txt: Zone, others: Zone = {}) => {
  const answers = new Map<string, DnsAnswer>();
  for (let round = 0; round < 12; round += 1) {
    const pending = pendingLookups(domain, answers);
    if (pending.length === 0) {
      break;
    }
    for (const lookup of pending) {
      const key = lookupKey(lookup);
      const values = lookup.type === "txt" ? txt[lookup.host] : others[key];
      answers.set(
        key,
        values === undefined && lookup.host.startsWith("down.")
          ? Either.left(
              new DnsLookupFailed({ host: lookup.host, reason: "ETIMEOUT" })
            )
          : Either.right(values ?? [])
      );
    }
  }
  return answers;
};

const checks = (domain: string, txt: Zone, others?: Zone) =>
  domainChecks(domain, resolveAll(domain, txt, others));

const item = (items: readonly HealthItem[], id: HealthItem["id"]) => {
  const found = items.find((entry) => entry.id === id);
  if (!found) {
    throw new Error(`missing ${id}`);
  }
  return found;
};

const rsaKey = (bits: number) =>
  generateKeyPairSync("rsa", { modulusLength: bits })
    .publicKey.export({ type: "spki", format: "der" })
    .toString("base64");

const KEY_2048 = rsaKey(2048);
const KEY_1024 = rsaKey(1024);
const KEY_512 = rsaKey(512);

const DOMAIN = "fund.example";
const DKIM = `google._domainkey.${DOMAIN}`;
const DMARC = `_dmarc.${DOMAIN}`;
const GOOD_DMARC = `v=DMARC1; p=quarantine; rua=mailto:dmarc@${DOMAIN}`;

const healthy = (spf: string): Zone => ({
  [DOMAIN]: [spf, "google-site-verification=abc"],
  [DKIM]: [`v=DKIM1; k=rsa; p=${KEY_2048}`],
  [DMARC]: [GOOD_DMARC],
  "_spf.google.com": [
    "v=spf1 include:_netblocks.google.com include:_netblocks2.google.com include:_netblocks3.google.com ~all",
  ],
  "_netblocks.google.com": ["v=spf1 ip4:35.190.247.0/24 ~all"],
  "_netblocks2.google.com": ["v=spf1 ip6:2001:4860:4000::/36 ~all"],
  "_netblocks3.google.com": ["v=spf1 ip4:172.217.0.0/19 ~all"],
});

describe("managed by Google", () => {
  for (const domain of ["gmail.com", "googlemail.com", "GMAIL.com"]) {
    test(`${domain} is not applicable`, () => {
      expect(checks(domain.toLowerCase(), {})).toEqual([
        {
          id: "managed_by_google",
          state: "not_applicable",
          title: "Managed by Google",
          detail: `Google manages SPF, DKIM, and DMARC for ${domain.toLowerCase()}. There's nothing to set up.`,
          evidence: domain.toLowerCase(),
        },
      ]);
    });
  }
});

describe("SPF", () => {
  const spf = (record: string | readonly string[], extra: Zone = {}) =>
    item(
      checks(DOMAIN, {
        ...healthy("unused"),
        [DOMAIN]: typeof record === "string" ? [record] : record,
        ...extra,
      }),
      "spf"
    );

  const cases: [
    string,
    string | readonly string[],
    Zone,
    HealthState,
    string?,
  ][] = [
    [
      "Google include and ~all",
      "v=spf1 include:_spf.google.com ~all",
      {},
      "good",
    ],
    [
      "Google include and -all",
      "v=spf1 include:_spf.google.com -all",
      {},
      "good",
    ],
    ["no record", [], {}, "action", "v=spf1 include:_spf.google.com ~all"],
    [
      "two records",
      [
        "v=spf1 include:_spf.google.com ~all",
        "v=spf1 include:mailgun.org -all",
      ],
      { "mailgun.org": ["v=spf1 ip4:1.2.3.4 ~all"] },
      "action",
      "v=spf1 include:_spf.google.com include:mailgun.org -all",
    ],
    [
      "missing Google",
      "v=spf1 include:mailgun.org ~all",
      { "mailgun.org": ["v=spf1 ip4:1.2.3.4 ~all"] },
      "action",
      "v=spf1 include:mailgun.org include:_spf.google.com ~all",
    ],
    [
      "+all",
      "v=spf1 include:_spf.google.com +all",
      {},
      "action",
      "v=spf1 include:_spf.google.com ~all",
    ],
    [
      "no all",
      "v=spf1 include:_spf.google.com",
      {},
      "watch",
      "v=spf1 include:_spf.google.com ~all",
    ],
    ["?all", "v=spf1 include:_spf.google.com ?all", {}, "watch"],
    [
      "unknown mechanism",
      "v=spf1 include:_spf.google.com bogus:x ~all",
      {},
      "action",
    ],
    [
      "redirect to a record with Google",
      "v=spf1 redirect=_spf.fund.example",
      { "_spf.fund.example": ["v=spf1 include:_spf.google.com -all"] },
      "good",
    ],
  ];

  for (const [name, record, extra, state, value] of cases) {
    test(`${name} is ${state}`, () => {
      const result = spf(record, extra);
      expect(result.state).toBe(state);
      if (value !== undefined) {
        expect(result.fix?.record).toEqual({
          type: "TXT",
          host: DOMAIN,
          value,
        });
      }
    });
  }

  test("counts lookups through nested includes and fails above 10", () => {
    const includes = Array.from(
      { length: 7 },
      (_, index) => `include:s${index}.example`
    );
    const zone = Object.fromEntries(
      includes.map((term) => [term.slice(8), ["v=spf1 ip4:10.0.0.1 ~all"]])
    );
    const result = spf(
      `v=spf1 include:_spf.google.com ${includes.join(" ")} ~all`,
      zone
    );
    expect(result.state).toBe("action");
    expect(result.evidence).toContain("11 of 10 DNS lookups");
  });

  test("ten lookups pass", () => {
    const includes = Array.from(
      { length: 6 },
      (_, index) => `include:s${index}.example`
    );
    const zone = Object.fromEntries(
      includes.map((term) => [term.slice(8), ["v=spf1 ip4:10.0.0.1 ~all"]])
    );
    const result = spf(
      `v=spf1 include:_spf.google.com ${includes.join(" ")} ~all`,
      zone
    );
    expect(result.state).toBe("good");
    expect(result.evidence).toContain("10 of 10 DNS lookups");
  });

  test("more than two void lookups fail", () => {
    const result = spf(
      "v=spf1 include:_spf.google.com include:gone1.example include:gone2.example a:gone3.example ~all"
    );
    expect(result.state).toBe("action");
    expect(result.detail).toContain("3 SPF lookups return nothing");
  });

  test("two void lookups pass", () => {
    expect(
      spf(
        "v=spf1 include:_spf.google.com include:gone1.example mx:gone2.example ~all"
      ).state
    ).toBe("good");
  });

  test("a and mx with answers are not void", () => {
    expect(
      spf(
        "v=spf1 a mx include:_spf.google.com include:gone1.example include:gone2.example ~all",
        {}
      ).state
    ).toBe("action");
    expect(
      item(
        checks(
          DOMAIN,
          {
            ...healthy("unused"),
            [DOMAIN]: [
              "v=spf1 a mx include:_spf.google.com include:gone1.example include:gone2.example ~all",
            ],
          },
          {
            [`a:${DOMAIN}`]: ["1.2.3.4"],
            [`mx:${DOMAIN}`]: ["aspmx.l.google.com"],
          }
        ),
        "spf"
      ).state
    ).toBe("good");
  });

  test("a DNS failure is not enough data", () => {
    expect(item(checks("down.example", {}), "spf").state).toBe(
      "not_enough_data"
    );
  });
});

describe("DKIM", () => {
  const dkim = (records: readonly string[]) =>
    item(
      checks(DOMAIN, {
        ...healthy("v=spf1 include:_spf.google.com ~all"),
        [DKIM]: records,
      }),
      "dkim"
    );

  test("a 2048-bit key is good and the evidence abbreviates it", () => {
    const result = dkim([`v=DKIM1; k=rsa; p=${KEY_2048}`]);
    expect(result.state).toBe("good");
    expect(result.evidence).toBe(
      `${DKIM}\nv=DKIM1; k=rsa; p=${KEY_2048.slice(0, 12)}…${KEY_2048.slice(-6)}`
    );
  });

  test("a 1024-bit key works and 2048 is preferred", () => {
    const result = dkim([`v=DKIM1; k=rsa; p=${KEY_1024}`]);
    expect(result.state).toBe("watch");
    expect(result.detail).toBe(
      "The DKIM key is 1024 bits. It works, and 2048 bits is preferred."
    );
  });

  test("a 512-bit key fails", () => {
    expect(dkim([`v=DKIM1; k=rsa; p=${KEY_512}`]).state).toBe("action");
  });

  test("sha1 only fails", () => {
    expect(dkim([`v=DKIM1; h=sha1; k=rsa; p=${KEY_2048}`]).state).toBe(
      "action"
    );
    expect(dkim([`v=DKIM1; h=sha1:sha256; k=rsa; p=${KEY_2048}`]).state).toBe(
      "good"
    );
  });

  test("an empty key is revoked", () => {
    expect(dkim(["v=DKIM1; k=rsa; p="]).detail).toBe(
      "The DKIM key is empty, which means it was revoked."
    );
  });

  test("missing says DMARC can't align and names the host to publish", () => {
    const result = dkim([]);
    expect(result.state).toBe("action");
    expect(result.detail).toBe(
      `There's no DKIM key at ${DKIM}. Google Workspace signs your mail with its default domain instead, so DMARC can't align with ${DOMAIN}.`
    );
    expect(result.fix?.record).toEqual({
      type: "TXT",
      host: DKIM,
      value: "v=DKIM1; k=rsa; p=<the key from the Admin console>",
    });
  });
});

describe("DMARC", () => {
  const dmarc = (records: readonly string[]) =>
    item(
      checks(DOMAIN, {
        ...healthy("v=spf1 include:_spf.google.com ~all"),
        [DMARC]: records,
      }),
      "dmarc"
    );

  const cases: [readonly string[], HealthState, string?][] = [
    [[GOOD_DMARC], "good"],
    [[`v=DMARC1; p=reject; pct=50; rua=mailto:dmarc@${DOMAIN}`], "good"],
    [[`v=DMARC1; p=none; rua=mailto:dmarc@${DOMAIN}`], "good"],
    [[], "action", `v=DMARC1; p=none; rua=mailto:dmarc@${DOMAIN}`],
    [[GOOD_DMARC, "v=DMARC1; p=none"], "action", GOOD_DMARC],
    [["v=DMARC1; rua=mailto:x@fund.example"], "action"],
    [
      ["v=DMARC1; p=quarantine"],
      "watch",
      `v=DMARC1; p=quarantine; rua=mailto:dmarc@${DOMAIN}`,
    ],
    [
      [`v=DMARC1; p=reject; sp=none; rua=mailto:dmarc@${DOMAIN}`],
      "watch",
      `v=DMARC1; p=reject; rua=mailto:dmarc@${DOMAIN}`,
    ],
  ];

  for (const [records, state, value] of cases) {
    test(`${records.join(" | ") || "none"} is ${state}`, () => {
      const result = dmarc(records);
      expect(result.state).toBe(state);
      if (value !== undefined) {
        expect(result.fix?.record).toEqual({ type: "TXT", host: DMARC, value });
      }
    });
  }
});

test("a healthy Workspace domain is good on every check", () => {
  expect(
    checks(DOMAIN, healthy("v=spf1 include:_spf.google.com ~all")).map(
      (entry) => [entry.id, entry.state]
    )
  ).toEqual([
    ["spf", "good"],
    ["dkim", "good"],
    ["dmarc", "good"],
  ]);
});
