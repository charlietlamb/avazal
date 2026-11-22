import { external, PULLS, pullUrl } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const KEY_ACCOUNT_THREADS: readonly SeedThread[] = [
  convo(
    external.ana,
    "Pilot dashboard beta: Thursday review",
    [
      [
        "out",
        "2 days",
        "The pilot dashboard beta is ready for your team. Maya will walk everyone through credits, the dollar totals and the export on Thursday.",
      ],
      [
        "in",
        "50 minutes",
        "Thursday works. Olive from finance will join too, she wants to see how credits reconcile against the invoice. Can you send logins for the three of us beforehand, and confirm the dashboard will show October usage?",
      ],
    ],
    {
      cc: [],
      with: [external.olive],
      draft: {
        _tag: "Ready",
        body: "Hi Ana, great, glad Olive can join. Maya will send logins for all three of you today, and the dashboard covers October usage in full, reconciled line by line against the invoice. See you Thursday.",
      },
    }
  ),
  convo(
    external.olive,
    "Credit rate card: two questions",
    [
      [
        "in",
        "3 hours",
        "Finance has been through the rate card. Two questions before we sign off: do unused credits roll over at the end of the quarter, and what happens if a team goes over its committed credits mid-month?",
      ],
    ],
    {
      unread: true,
      with: [external.ana],
      draft: {
        _tag: "Ready",
        body: "Hi Olive, thanks for going through it. Unused credits roll over for {{gap:1}}, then expire. If a team goes over its commitment mid-month, usage keeps running and the overage is billed at {{gap:2}} on the next invoice, so nobody gets cut off.",
        gaps: [
          {
            id: 1,
            label: "Rollover period",
            question: "How long do unused credits roll over?",
          },
          {
            id: 2,
            label: "Overage rate",
            question: "What rate is overage billed at?",
          },
        ],
      },
    }
  ),
  convo(
    external.keiko,
    "SSO and SCIM: security review notes",
    [
      [
        "in",
        "14 days",
        "Our security review of Brindle is nearly done. The blocker is identity: we need Okta SSO and SCIM 2.0 provisioning so the 40 teams that bill through you get seats without tickets.",
      ],
      [
        "out",
        "14 days",
        "Understood, that's our top item for NVIDIA. Daniel is building SCIM provisioning and the PRD covers SAML, group-to-role mapping and deprovisioning.",
      ],
      [
        "daniel",
        "9 days",
        `The SCIM endpoints are up for review in ${pullUrl(PULLS.scim.number)}. We tested against an Okta preview tenant: create, update, deactivate and group push all work.`,
      ],
      [
        "in",
        "5 days",
        "Our Okta admin ran the test plan and found one issue: deactivating a user didn't revoke their API keys. Everything else passed.",
      ],
      [
        "daniel",
        "4 days",
        "Fixed. Deactivation now revokes keys and sessions in the same transaction. Can your admin run the plan once more?",
      ],
      [
        "in",
        "1 day",
        "All green. We'll move this to production approval on our side. Thank you for turning it around so quickly.",
      ],
    ],
    { tab: "other", cc: [external.ana] }
  ),
  convo(
    external.raj,
    "Usage event schema for GPU hours",
    [
      [
        "in",
        "10 days",
        "We want to meter GPU hours as well as tokens. Can a usage event carry a custom dimension, and can both appear on one invoice line?",
      ],
      [
        "out",
        "10 days",
        "Yes. Events accept any number of named dimensions and each dimension can have its own rate. Daniel will send a sample payload.",
      ],
      [
        "daniel",
        "9 days",
        "Sample payload attached with gpu_hours and tokens on the same event. They appear as separate lines under one product on the invoice.",
      ],
      [
        "in",
        "7 days",
        "That works. We'll start emitting both dimensions next week.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.ingrid,
    "Bulk export to our warehouse",
    [
      [
        "in",
        "13 days",
        "We need every usage event and invoice line in our warehouse every night. At 400M rows a month the API isn't practical. Can you export to cloud storage?",
      ],
      [
        "out",
        "13 days",
        "Agreed, paging an API for that volume is the wrong tool. We're building an async bulk export that writes partitioned files to S3 or GCS each night. Daniel owns it.",
      ],
      [
        "daniel",
        "6 days",
        `The export is in review at ${pullUrl(PULLS.bulkExport.number)}. Files are Parquet, partitioned by day and merchant, with a manifest for completeness checks. Which cloud do you want first?`,
      ],
      [
        "in",
        "1 day",
        "GCS first, please. Our loader expects Parquet, so that's ideal. Could the manifest include row counts per file?",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Ingrid, GCS first it is. The manifest will include row counts and a checksum per file, and Daniel will send a sample export to a test bucket so your loader can be checked before launch.",
      },
    }
  ),
  convo(
    external.marcus,
    "Q4 commitment and forecast",
    [
      [
        "in",
        "7 days",
        "Finance is planning Q4. If Black Friday volume is as strong as last year, we'll use about 40% more credits than committed. Better to increase the commitment now than pay overage?",
      ],
      [
        "out",
        "6 days",
        "Almost certainly. Sarah will model it with your volume curve and show where the break-even sits.",
      ],
      [
        "sarah",
        "5 days",
        "Model attached. Raising the commitment by 35% beats overage once you pass 110% of the current figure, and Black Friday alone gets you there.",
      ],
      [
        "in",
        "2 days",
        "Agreed. Send the amended order form and we'll sign this week.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.nina,
    "Invoice grouping for Plus partners",
    [
      [
        "in",
        "5 days",
        "Our Plus partners each have dozens of merchant sub-accounts. Right now they receive one invoice per sub-account, which is unusable. Could sub-accounts roll up to a single invoice per partner?",
      ],
      [
        "out",
        "5 days",
        "Understood, that's a clear improvement. Priya will design the grouped layout and I'll confirm timing once we've scoped it.",
      ],
      [
        "in",
        "4 days",
        "Thank you. We'd also want each sub-account's total visible as a line, so partners can bill merchants onward.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.nathan,
    "Residency attestation wording",
    [
      [
        "in",
        "2 days",
        "Our legal team reviewed the draft residency attestation. They'd like it to name the specific EU regions and state that backups stay in-region too.",
      ],
      [
        "out",
        "2 days",
        "Both are reasonable. Tom will confirm backup placement and update the wording.",
      ],
      [
        "tom",
        "1 day",
        `Backups are in-region, and the attestation now lists Frankfurt and Dublin explicitly. Changes are in ${pullUrl(PULLS.residency.number)}.`,
      ],
      [
        "in",
        "4 hours",
        "Updated wording is approved. Legal would like a signed copy dated this month.",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Nathan, thank you. We'll send a signed copy dated this month by Friday, with the Frankfurt and Dublin regions named as requested.",
      },
    }
  ),
  convo(
    external.helena,
    "Pilot scope for Services Infrastructure",
    [
      [
        "in",
        "18 days",
        "My team would like to pilot Brindle for internal chargeback of inference costs. Could we agree a scope for a six-week pilot?",
      ],
      [
        "out",
        "17 days",
        "Gladly. I'd suggest three teams, daily usage reporting and a weekly review. Sarah will draft a one-page plan.",
      ],
      [
        "sarah",
        "15 days",
        "Pilot plan attached: three teams, daily metering, a shared dashboard and Friday reviews. We'll measure how long it takes finance to close a month.",
      ],
      [
        "in",
        "12 days",
        "Approved. Victor will handle the paperwork, so please send the order form to him.",
      ],
    ],
    { tab: "other", archived: true }
  ),
  convo(
    external.victor,
    "Order form and payment terms",
    [
      [
        "in",
        "6 days",
        "Order form received. Our standard terms are net 60, and the draft says net 30. Can you accommodate?",
      ],
      [
        "out",
        "5 days",
        "We can do net 45 on an annual commitment. Net 60 would need a discount trade, so let me know which you prefer.",
      ],
      [
        "in",
        "1 day",
        "Net 45 works. Please reissue the order form with that change.",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Victor, done. The reissued order form with net 45 terms is attached. Let me know if procurement needs anything else to sign.",
      },
    }
  ),
  convo(
    external.ethan,
    "Idempotency key header name",
    [
      [
        "in",
        "11 days",
        "Quick question on the new webhook idempotency keys: which header carries it, and is it stable across retries?",
      ],
      [
        "daniel",
        "11 days",
        "The header is Brindle-Idempotency-Key, and it's identical on every retry of the same event, so you can dedupe on it.",
      ],
    ],
    { tab: "other" }
  ),
];
