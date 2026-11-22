import { docLink } from "../cards";
import type { Entry } from "../script";

export const extShopify: readonly Entry[] = [
  [
    14,
    "14:00",
    "charlie",
    "Welcome Nina, Marcus, Ingrid and Ethan. This channel is our direct line for peak season prep. Sarah and Daniel will respond fastest.",
    { pin: true, rx: [["wave", "nina", "marcus", "ingrid", "ethan"]] },
  ],
  [
    14,
    "14:25",
    "nina",
    "Thanks! Top of our list: a nightly warehouse export that scales to peak, invoice grouping per merchant partner, and safer webhook retries.",
  ],
  [
    13,
    "10:20",
    "ingrid",
    "For the export: we need every usage event and invoice line, about 400M rows a month, landing in our warehouse by 06:00 UTC daily.",
    {
      replies: [
        [
          4,
          "daniel",
          "We'll write parquet files to your S3 or GCS bucket, partitioned by day. The job is resumable by cursor, so a failure mid-run doesn't start over.",
        ],
        [
          9,
          "ingrid",
          "Resumable matters. Last vendor restarted from scratch and missed the window twice.",
        ],
        [14, "daniel", "Exactly the failure mode we designed against."],
      ],
    },
  ],
  [
    13,
    "11:00",
    "ethan",
    "On the webhook side we saw duplicate invoice events during a replay test. Is there a way to dedupe on our end?",
  ],
  [
    13,
    "11:20",
    "daniel",
    "Every event has an idempotency key in the header. We're also adding retry-safe delivery on our side. I'll share the details tomorrow.",
  ],
  [
    12,
    "09:30",
    "marcus",
    "From finance: what happens to our invoices if the export fails? We need a guarantee that billing is independent of the export job.",
  ],
  [
    12,
    "09:50",
    "tom",
    "Billing is fully independent. Export reads from a replica and has no write path into invoices.",
  ],
  [12, "10:05", "marcus", "Thanks Tom, that answers my main concern."],
  [
    11,
    "11:10",
    "nina",
    "Our merchant partners (Plus) have 50 to 500 sub-accounts each. Each partner wants one invoice that rolls up all sub-accounts, with a breakdown by merchant.",
  ],
  [
    11,
    "11:35",
    "priya",
    "That's a grouping key on the invoice and a new section in the layout. I'll mock a version and share it in a week.",
  ],
  [
    11,
    "15:20",
    "ingrid",
    "Our data team tested your sample export. Schema looks clean. One request: include `merchant_id` on every row.",
  ],
  [
    11,
    "15:40",
    "daniel",
    "Added. It's a nullable column and we'll populate it from your event metadata.",
  ],
  [
    10,
    "10:00",
    "ethan",
    "Peak traffic plan: we expect 6x normal event volume from Thursday through Monday. Black Friday starts next week.",
    {
      rx: [
        ["fire", "daniel", "tom"],
        ["eyes", "sarah"],
      ],
    },
  ],
  [
    10,
    "10:25",
    "tom",
    "We load-tested at 12x your normal volume last night. Ingest autoscaling held with p95 under 400ms.",
  ],
  [
    10,
    "14:50",
    "ethan",
    "Great. Can we have a status page subscription to the ingest and webhook components?",
  ],
  [10, "15:05", "sarah", "Done, I've added the four of you."],
  [
    9,
    "09:40",
    "daniel",
    "Bulk export beta is running against your sandbox bucket. First nightly run completed in 44 minutes.",
    { rx: [["tada", "ingrid", "ethan"]] },
  ],
  [
    9,
    "10:15",
    "ingrid",
    "Excellent. We validated row counts against our own events and they match to the row.",
  ],
  [
    9,
    "14:30",
    "ethan",
    "Retry test summary: replayed 120k webhook events with 5% simulated failures. Found 9 duplicates.",
  ],
  [
    9,
    "14:55",
    "daniel",
    "Thanks for the precise report. Root cause is a race between a retry and a late success. Fixing today.",
  ],
  [
    8,
    "10:30",
    "daniel",
    "Idempotency keys are now enforced on the receiving side of our retry queue. Replay window is 24 hours.",
  ],
  [
    8,
    "16:00",
    "ethan",
    "Re-ran the replay test: zero duplicates over 500k events. Nice.",
    {
      rx: [
        ["white_check_mark", "daniel", "tom", "sarah"],
        ["tada", "charlie"],
      ],
    },
  ],
  [
    7,
    "10:10",
    "nina",
    "Another ask: we want webhook delivery logs in the dashboard so our support can answer 'did this fire?' without tickets.",
  ],
  [
    7,
    "10:35",
    "maya",
    "Yes, a delivery log with status, attempts and a replay button per event. I'll sketch it.",
  ],
  [
    7,
    "14:00",
    "marcus",
    "Procurement asked how we're covered under your DPA for the EU merchants. Who should they speak to?",
  ],
  [
    7,
    "14:10",
    "sarah",
    "I'll send the DPA and set up a call with Tom on the sub-processor list.",
  ],
  [
    6,
    "09:50",
    "ingrid",
    "Our warehouse team asked: can the export include a manifest file listing the day's files and checksums?",
    {
      replies: [
        [
          5,
          "daniel",
          "Yes, `manifest.json` with file names, row counts and SHA-256.",
        ],
        [8, "ingrid", "Brilliant, that'll automate our load validation."],
      ],
    },
  ],
  [
    6,
    "13:00",
    "ethan",
    "Two engineers on our side have started integrating the webhook logs API. Will ask questions here.",
  ],
  [
    5,
    "10:20",
    "daniel",
    "Heads up: tonight's export will run with 8 workers instead of 4. If it finishes earlier, great, and if not, let us know.",
  ],
  [5, "10:30", "ingrid", "Will do."],
  [
    4,
    "09:40",
    "ingrid",
    "Export finished at 03:12 UTC, 54 minutes. 410M rows. Massive improvement on the previous vendor.",
    {
      rx: [
        ["rocket", "daniel", "charlie", "tom"],
        ["chart_with_upwards_trend", "tom"],
      ],
    },
  ],
  [
    4,
    "09:50",
    "charlie",
    "Ingrid, that's wonderful to hear. Can we use the number in a case study with your approval?",
  ],
  [
    4,
    "10:30",
    "marcus",
    "Let me check with comms. I'd say yes if we can review the copy.",
  ],
  [
    4,
    "14:20",
    "nina",
    "Invoice grouping sketch from Priya is great. Is the sub-account breakdown collapsible?",
    {
      attachments: [
        docLink(
          "invoice-grouping",
          "Merchant-level invoice grouping",
          "Roll merchant sub-accounts up to one invoice per partner."
        ),
      ],
    },
  ],
  [
    4,
    "14:50",
    "priya",
    "Yes, collapsed by default, expandable per merchant. Printing expands everything.",
  ],
  [
    3,
    "10:00",
    "ethan",
    "Peak readiness checklist from our side is done. Anything we should check on yours?",
  ],
  [
    3,
    "10:20",
    "tom",
    "Yes: please confirm your IP allowlist includes our new webhook egress range. List is in the status page.",
  ],
  [
    3,
    "10:45",
    "ethan",
    "Added. We'll watch the first hour of Thursday closely.",
  ],
  [
    3,
    "15:00",
    "sarah",
    "I'll be on call during the first four hours of Black Friday. Direct line is in the channel topic.",
  ],
  [
    2,
    "09:30",
    "nina",
    "Marcus signed the case study approval. Copy is in the drive.",
  ],
  [
    2,
    "11:00",
    "ingrid",
    "Warehouse load check: 100% of files loaded, zero schema errors for 5 days.",
  ],
  [
    2,
    "11:20",
    "daniel",
    "I'll mark the beta complete. Next, we'll turn on the GCS destination for your analytics team.",
  ],
  [
    1,
    "09:15",
    "ethan",
    "Today we're running our last load rehearsal. Starting 10:00 UTC, expect 8x normal traffic for 30 minutes.",
    {
      rx: [
        ["fire", "daniel"],
        ["muscle", "tom"],
      ],
    },
  ],
  [
    1,
    "11:30",
    "tom",
    "Rehearsal complete from our side. p95 ingest 380ms, zero 5xx, zero retries. We're ready.",
  ],
  [
    1,
    "11:40",
    "ethan",
    "Same. Looks great.",
    { rx: [["tada", "sarah", "daniel", "charlie"]] },
  ],
  [
    0,
    "08:30",
    "nina",
    "Good morning! One small request: could we get a weekly email summary of export volume and failures for our team?",
  ],
  [
    0,
    "08:50",
    "sarah",
    "Absolutely. I'll set that up today and send a sample for your review.",
  ],
];
