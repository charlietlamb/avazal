import { docLink } from "../cards";
import type { Entry } from "../script";

export const extFigma: readonly Entry[] = [
  [
    14,
    "16:00",
    "charlie",
    "Welcome Ben and Chloe. This is our shared channel for the credit balance and invoice work. Maya and Priya are the designers behind both.",
    { pin: true, rx: [["wave", "ben", "chloe"]] },
  ],
  [
    14,
    "16:20",
    "chloe",
    "Thanks! The AI features are growing fast, so finance and support both need a clear view of remaining credits.",
  ],
  [
    13,
    "10:15",
    "ben",
    "From the platform side: we want credits shown per workspace with a dollar total, a clear low-credit warning and a link to the invoice.",
  ],
  [
    13,
    "10:40",
    "maya",
    "That's exactly what we're sketching. I'll share the first draft this week.",
  ],
  [
    12,
    "09:50",
    "maya",
    "First sketch of the credit balance widget. Big dollar total on top, credits count below, a 30-day burn sparkline.",
    {
      attachments: [
        docLink(
          "credit-balance",
          "Credit balance",
          "See remaining AI credits with a dollar total for every workspace."
        ),
      ],
      rx: [
        ["art", "chloe", "ben"],
        ["eyes", "priya"],
      ],
    },
  ],
  [
    12,
    "10:30",
    "chloe",
    "Love it. Can we see rollover credits separately from purchased credits?",
  ],
  [12, "10:50", "maya", "Yes, in the tooltip and in the detail drawer."],
  [
    11,
    "11:20",
    "ben",
    "Finance wants to know how credits are consumed per feature. Can the drawer show a breakdown by AI feature?",
  ],
  [
    11,
    "11:45",
    "tom",
    "We have the usage events with a `feature` tag. If you're sending that today, we can group by it.",
  ],
  [11, "11:55", "chloe", "We are. I'll confirm the tag names."],
  [
    10,
    "10:00",
    "priya",
    "Invoice layout v3 draft is ready for feedback. Lines are grouped by product with a usage chart per group.",
    { rx: [["fire", "ben", "chloe"]] },
  ],
  [
    10,
    "10:25",
    "ben",
    "This is much better than what we have. Can the chart show the previous period for comparison?",
  ],
  [
    10,
    "10:40",
    "priya",
    "A faint line for the previous period. Added in the next iteration.",
  ],
  [
    9,
    "09:30",
    "chloe",
    "Is there a way to see projected credit exhaustion date? We want to nudge teams before they run out.",
  ],
  [
    9,
    "09:55",
    "maya",
    "Yes, a projection based on the trailing 14-day burn. It will say 'at this rate, credits run out around 12 Dec'.",
  ],
  [
    8,
    "13:10",
    "ben",
    "Our finance team asked if the invoice can print on A4 and Letter. We have teams in London and San Francisco.",
  ],
  [8, "13:25", "priya", "Both supported and tested."],
  [
    7,
    "10:50",
    "chloe",
    "The dashboard widget is live in our staging workspace. Looks great with real data. A small bug: the sparkline is flat for new workspaces.",
    {
      replies: [
        [
          3,
          "maya",
          "Thanks, the empty state treats zero data as a flat line. Fixing to show 'no usage yet'.",
        ],
        [9, "chloe", "Perfect."],
      ],
    },
  ],
  [
    6,
    "11:20",
    "ben",
    "We'd like to renew with two more workspaces. Let's finalise the order form this week.",
  ],
  [6, "11:30", "sarah", "Wonderful news. I'll send the order form today."],
  [
    5,
    "09:45",
    "ben",
    "Order form signed. Thanks everyone for the quick turnaround on the invoice work.",
    {
      rx: [
        ["tada", "charlie", "sarah", "maya", "priya", "tom"],
        ["heart", "maya"],
      ],
    },
  ],
  [5, "10:00", "charlie", "Thank you Ben. We're excited to expand with Figma."],
  [
    4,
    "14:20",
    "chloe",
    "Small request: webhooks when credits fall below 20% so our own admin tools can notify teams.",
  ],
  [
    4,
    "14:45",
    "tom",
    "That's what spend alerts do. A beta is two weeks out. We'll include you.",
  ],
  [
    3,
    "10:10",
    "ben",
    "Our finance lead tried invoice v3. She said it's the first vendor invoice she doesn't have to rebuild in a spreadsheet.",
    { rx: [["tada", "priya", "maya"]] },
  ],
  [3, "10:30", "priya", "That made my week."],
  [
    2,
    "11:00",
    "chloe",
    "Credit balance: can the drawer show per-team consumption? We have four teams sharing a workspace.",
  ],
  [2, "11:20", "maya", "Possible. Let me find the cheapest design for it."],
  [
    1,
    "10:00",
    "maya",
    "Per-team breakdown mock: a stacked bar with team colours and a table below. Review when you can.",
  ],
  [
    1,
    "10:45",
    "chloe",
    "Looks great. Let's ship it as soon as engineering is ready.",
  ],
  [
    0,
    "09:40",
    "ben",
    "Morning! Finance is happy with the invoice. Can you ping me when the credit widget is in review?",
  ],
  [0, "09:55", "maya", "Will do. It's with Tom and Priya now."],
];
