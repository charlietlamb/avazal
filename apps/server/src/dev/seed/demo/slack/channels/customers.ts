import type { Entry } from "../script";

export const customers: readonly Entry[] = [
  [
    14,
    "09:50",
    "sarah",
    "Weekly customer pulse: 31 active accounts, 4 at risk, 6 expanding. The 'at risk' four are all waiting on a single feature, not unhappy. Details in the request list tab.",
    { pin: true, rx: [["eyes", "charlie", "tom"]] },
  ],
  [
    14,
    "11:30",
    "charlie",
    "Biggest levers this quarter are NVIDIA, Shopify and Figma. If any of the three slip, I want to know the same day.",
  ],
  [
    13,
    "10:10",
    "sarah",
    "NVIDIA kickoff for SSO + SCIM went well. Keiko's team has 40 internal teams waiting to self-serve seats. Okta is their IdP.",
    { rx: [["fire", "charlie", "daniel"]] },
  ],
  [
    13,
    "10:25",
    "daniel",
    "I can have the first endpoints in staging by Thursday. Keiko can start testing then.",
  ],
  [
    13,
    "15:40",
    "sarah",
    "Apple supplier security questionnaire arrived: 212 questions. Victor wants it back in two weeks.",
    {
      replies: [
        [
          4,
          "charlie",
          "I'll take the first pass on policy questions. Tom, engineering questions go to you.",
        ],
        [8, "tom", "I'll set up a doc, one tab per section."],
        [13, "sarah", "I'll track completion percent in the list."],
      ],
    },
  ],
  [
    12,
    "10:00",
    "sarah",
    "Shopify bulk export is a must for peak season. Ingrid wants a nightly export of 400M rows a month into their warehouse. Daniel, are we confident?",
    {
      replies: [
        [
          7,
          "daniel",
          "Yes. Streaming parquet writer, resumable by cursor. First prototype ran last night.",
        ],
      ],
    },
  ],
  [
    12,
    "14:20",
    "charlie",
    "Quick decision needed on Notion: they want seat + usage on one invoice. Leo is pushing for an answer by end of month.",
  ],
  [
    12,
    "14:35",
    "sarah",
    "I'd say yes in principle. The hybrid pricing doc covers it.",
    { rx: [["thumbsup", "charlie"]] },
  ],
  [
    11,
    "09:40",
    "sarah",
    "Win: Airbnb signed off on multi-currency invoices. Kenji asked if we can do FX locks per billing period, and we already did.",
    { rx: [["tada", "charlie", "tom", "maya"]] },
  ],
  [
    11,
    "13:30",
    "sarah",
    "Risk: Microsoft's Samir asked about Azure Marketplace metering. We said Q1, he heard 'maybe never'. Calling him today.",
  ],
  [
    11,
    "16:10",
    "sarah",
    "Samir call done. He's fine with Q1 if we share a design note by next month. Logging it as medium priority.",
    { rx: [["pray", "charlie"]] },
  ],
  [
    10,
    "10:30",
    "charlie",
    "OpenAI's Hannah says spend alerts are blocking their finance review. They need alerts within a minute of the 80% mark.",
  ],
  [
    10,
    "10:50",
    "tom",
    "That's the architecture I sketched. I can have a beta in two weeks.",
  ],
  [
    10,
    "15:00",
    "sarah",
    "Meta's Tomás asked if throttling per key can be tied to credits. Low priority for them but the same shape as OpenAI's ask.",
  ],
  [
    9,
    "09:30",
    "sarah",
    "Renewal tracker: Figma, Linear and Notion renew in the next 60 days. All healthy.",
  ],
  [
    9,
    "11:50",
    "charlie",
    "Figma is the one to watch. Ben's finance team wants invoice v3 before they sign the extension.",
  ],
  [
    9,
    "12:05",
    "priya",
    "On it. Merge is planned for early next week, I'll send screenshots for Ben.",
    { rx: [["pray", "sarah"]] },
  ],
  [
    8,
    "10:20",
    "sarah",
    "Escalation: Shopify's webhook retries duplicated 120 invoice events during their load test. Ethan flagged it in {ch:shopify}.",
    {
      replies: [
        [3, "daniel", "Known issue, fix is idempotency keys. Shipping today."],
        [7, "tom", "I'll monitor the DLQ overnight."],
        [16, "sarah", "Thanks. I told Ethan we'd confirm tomorrow."],
      ],
    },
  ],
  [
    8,
    "14:00",
    "daniel",
    "Idempotency keys are merged. Replayed their traffic through staging, zero duplicates.",
    {
      rx: [
        ["white_check_mark", "sarah", "tom"],
        ["tada", "charlie"],
      ],
    },
  ],
  [
    7,
    "09:50",
    "sarah",
    "Apple's Helena confirmed data residency is a hard gate for their security review. EU-only storage and an attestation PDF.",
    {
      replies: [
        [
          5,
          "tom",
          "The attestation endpoint is designed. We need legal to approve the wording.",
        ],
        [10, "charlie", "I'll send it to our counsel today."],
      ],
    },
  ],
  [
    7,
    "13:20",
    "sarah",
    "Perplexity's Nadia wants usage invoices split per team. We can already do this with cost centres. Could be a quick win.",
  ],
  [
    6,
    "10:15",
    "sarah",
    "Customer calls today: Notion 11:00, Cursor 14:00, Cloudflare 16:00. Prep notes are in the shared drive.",
  ],
  [
    6,
    "16:30",
    "sarah",
    "Cursor wants real-time spend alerts too (same as OpenAI). Felix mentioned a launch on Wednesday and wants their rate limit raised, approved in {ch:billing}.",
  ],
  [
    5,
    "10:00",
    "charlie",
    "Figma extended and added two workspaces. First thanks to Maya and Priya, and a big one to Sarah for holding the line.",
    { rx: [["tada", "sarah", "maya", "priya", "tom", "daniel"]] },
  ],
  [
    5,
    "14:00",
    "sarah",
    "Shopify's Nina asked about merchant-level invoice grouping. Not started, but she'd like a sketch by end of month.",
  ],
  [
    4,
    "09:35",
    "sarah",
    "NVIDIA's Olive raised a new one: committed-spend drawdown by cost centre. Each team wants its own alerts against a shared commitment.",
  ],
  [
    4,
    "09:50",
    "charlie",
    "Medium priority, 4 weeks. Log it with Olive as requester and Sarah as owner.",
  ],
  [
    4,
    "15:10",
    "sarah",
    "Customer pulse: NPS from last week's survey is 61, up from 54. Biggest quote: 'You answered my email before I finished writing the next one.'",
    { rx: [["heart", "charlie", "maya", "tom"]] },
  ],
  [
    3,
    "10:05",
    "sarah",
    "Okta SCIM is verified in NVIDIA's test tenant. Keiko's pen test starts next week.",
    { rx: [["rocket", "daniel", "tom", "charlie"]] },
  ],
  [
    3,
    "11:00",
    "charlie",
    "Great. Ask Keiko to send the pen test scope so we can pre-fix obvious things.",
  ],
  [
    3,
    "16:45",
    "sarah",
    "Apple legal asked a follow-up on sub-processors. Anyone seen the list?",
    {
      replies: [
        [
          4,
          "tom",
          "In the trust centre, last updated October. I'll check it's complete.",
        ],
      ],
    },
  ],
  [
    2,
    "09:45",
    "sarah",
    "Linear's Noor (customer success there) asked for a testimonial. I said we'd draft something and send for review.",
  ],
  [2, "11:15", "charlie", "Please do. Keep it factual and short."],
  [
    2,
    "14:00",
    "sarah",
    "Microsoft's Beatriz asked for a procurement packet: SOC 2 report, DPA and insurance certificates. Sending today.",
  ],
  [
    2,
    "16:20",
    "tom",
    "SOC 2 Type II report is current through May. I'll attach the bridge letter.",
  ],
  [
    1,
    "09:30",
    "sarah",
    "Shopify bulk export beta is running on one region. Ingrid reports 280M rows in 38 minutes.",
    {
      rx: [
        ["fire", "daniel", "charlie"],
        ["chart_with_upwards_trend", "tom"],
      ],
    },
  ],
  [
    1,
    "10:15",
    "daniel",
    "Within target. We'll extend to the second region tomorrow.",
  ],
  [
    1,
    "13:10",
    "sarah",
    "At risk update: no accounts flagged red this week. Two yellow (Linear, Spotify), both waiting on docs updates.",
  ],
  [
    1,
    "15:00",
    "charlie",
    "I want a 15-minute summary for the board of what customers are asking for. Sarah, can you pull it from the list tab?",
    {
      replies: [
        [
          2,
          "sarah",
          "Yes. I'll group by customer and tag shipped vs in progress.",
        ],
      ],
    },
  ],
  [
    0,
    "08:45",
    "sarah",
    "Morning. Apple's questionnaire is at 63%. Remaining sections are engineering heavy, @tom will review this afternoon.",
  ],
  [0, "09:10", "tom", "Yes. I'll block 2 hours after standup."],
];
