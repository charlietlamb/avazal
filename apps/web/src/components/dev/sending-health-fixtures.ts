import type { DomainHealth, HealthItem } from "@avazal/schema/deliverability";

export const SENDING_HEALTH_STATES = [
  "design",
  "verifying",
  "healthy",
  "held",
  "loading",
  "empty",
] as const;
export type SendingHealthState = (typeof SENDING_HEALTH_STATES)[number];

const DOMAIN = "avazal.com";
const NOW = Date.now();
const DAY_MS = 86_400_000;
const at = (days: number) => new Date(NOW + days * DAY_MS);

const spf: HealthItem = {
  id: "spf",
  state: "good",
  title: "SPF",
  detail: `Google Workspace is allowed to send for ${DOMAIN}.`,
  evidence: "v=spf1 include:_spf.google.com ~all",
};

const dkimMissing: HealthItem = {
  id: "dkim",
  state: "action",
  title: "DKIM",
  detail: `There's no DKIM key at google._domainkey.${DOMAIN}. Google Workspace signs your mail with its default domain instead, so DMARC can't align with ${DOMAIN}.`,
  evidence: "",
  fix: {
    summary:
      "In the Google Admin console, open Apps, Google Workspace, Gmail, Authenticate email. Generate a 2048-bit key, publish it as this TXT record, then click Start authentication.",
    record: {
      type: "TXT",
      host: `google._domainkey.${DOMAIN}`,
      value: "v=DKIM1; k=rsa; p=<the key from the Admin console>",
    },
  },
};

const dkimGood: HealthItem = {
  id: "dkim",
  state: "good",
  title: "DKIM",
  detail: `Mail is signed with a 2048-bit key for ${DOMAIN}.`,
  evidence: "",
};

const dmarcWatch: HealthItem = {
  id: "dmarc",
  state: "watch",
  title: "DMARC",
  detail:
    "The record has no rua= address, so nobody receives the reports that show who sends as you.",
  evidence: "v=DMARC1; p=none",
  fix: {
    summary:
      "Replace the record with this one to receive daily reports. Keep p=none until the reports look clean.",
    record: {
      type: "TXT",
      host: `_dmarc.${DOMAIN}`,
      value: `v=DMARC1; p=none; rua=mailto:dmarc@${DOMAIN}`,
    },
  },
};

const dmarcGood: HealthItem = {
  id: "dmarc",
  state: "good",
  title: "DMARC",
  detail: "Receivers know to quarantine mail that fails, and send you reports.",
  evidence: "",
};

const bounce = (state: HealthItem["state"], detail: string): HealthItem => ({
  id: "bounce_rate",
  state,
  title: "Bounce rate",
  detail,
  evidence: "1 of 61 recipients bounced in 30 days",
});

const policy: HealthItem = {
  id: "policy_rejections",
  state: "good",
  title: "Policy rejections",
  detail: "No receiver rejected your mail as spam or for policy in 30 days.",
  evidence: "No policy rejections in 30 days",
};

const postmasterData: HealthItem = {
  id: "postmaster",
  state: "good",
  title: "Google Postmaster",
  detail: "Spam rate 0.05% over the last 2 days.",
  evidence:
    "spam rate 0.05% · SPF 100% · DKIM 100% · DMARC 100% · delivery errors 0 · compliance: compliant",
};

const DESIGN: DomainHealth = {
  domain: DOMAIN,
  state: "action",
  items: [
    spf,
    dkimMissing,
    dmarcWatch,
    bounce(
      "not_enough_data",
      "Not enough mail sent through Avazal in 30 days to measure."
    ),
    policy,
  ],
  ramps: [
    {
      mailbox: `charlie@${DOMAIN}`,
      week: 3,
      weeks: 6,
      sentToday: 38,
      limitToday: 50,
      held: false,
      nextIncrease: { on: at(4), perDay: 65 },
      endsOn: at(25),
    },
  ],
  suppressed: [
    {
      address: "old.lead@lumen.health",
      mailbox: `charlie@${DOMAIN}`,
      suppressedAt: at(-3),
    },
  ],
  checkedAt: new Date(NOW - 120_000),
  postmaster: { _tag: "NeedsPermission", accountId: "macc_1" },
};

const FIXTURES: Record<SendingHealthState, readonly DomainHealth[] | null> = {
  design: [DESIGN],
  verifying: [
    {
      ...DESIGN,
      postmaster: {
        _tag: "Verifying",
        accountId: "macc_1",
        record: {
          type: "TXT",
          host: DOMAIN,
          value: `google-site-verification=fake-${DOMAIN}`,
        },
      },
    },
  ],
  healthy: [
    {
      ...DESIGN,
      state: "good",
      items: [
        spf,
        dkimGood,
        dmarcGood,
        bounce("good", "Almost every address you send to exists."),
        policy,
        postmasterData,
      ],
      ramps: [],
      suppressed: [],
      postmaster: { _tag: "Verified", accountId: "macc_1" },
    },
    {
      domain: "gmail.com",
      state: "not_applicable",
      items: [
        {
          id: "managed_by_google",
          state: "not_applicable",
          title: "Managed by Google",
          detail: "Google handles SPF, DKIM and DMARC for gmail.com.",
          evidence: "",
        },
        bounce(
          "not_enough_data",
          "Not enough mail sent through Avazal in 30 days to measure."
        ),
        policy,
      ],
      ramps: [],
      suppressed: [],
      checkedAt: new Date(NOW - 120_000),
    },
  ],
  held: [
    {
      ...DESIGN,
      items: [
        spf,
        dkimGood,
        dmarcGood,
        bounce(
          "watch",
          "More addresses are bouncing than receivers like. Check addresses before sending."
        ),
        policy,
      ],
      state: "watch",
      ramps: [
        {
          mailbox: `charlie@${DOMAIN}`,
          week: 3,
          weeks: 6,
          sentToday: 29,
          limitToday: 29,
          held: true,
          nextIncrease: { on: at(9), perDay: 35 },
          endsOn: at(25),
        },
        {
          mailbox: `ops@${DOMAIN}`,
          week: 6,
          weeks: 6,
          sentToday: 4,
          limitToday: 50,
          held: false,
          endsOn: at(2),
        },
      ],
      suppressed: [
        ...DESIGN.suppressed,
        {
          address: "nobody@harbor.vc",
          mailbox: `ops@${DOMAIN}`,
          suppressedAt: at(-9),
        },
      ],
      postmaster: {
        _tag: "Forbidden",
        accountId: "macc_1",
        email: `charlie@${DOMAIN}`,
      },
    },
  ],
  loading: null,
  empty: [],
};

export const sendingHealthFixture = (state: SendingHealthState) =>
  FIXTURES[state];
