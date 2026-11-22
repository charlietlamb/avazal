import { docLink } from "../cards";
import type { Entry } from "../script";

export const design: readonly Entry[] = [
  [
    14,
    "10:00",
    "maya",
    "Design priorities for the fortnight: invoice layout v3 (Priya), credit balance widget (me), SCIM admin screens (me, once Daniel's API lands). Launch tracker tab has owners and dates.",
    { pin: true, rx: [["eyes", "priya", "daniel"]] },
  ],
  [
    14,
    "14:30",
    "priya",
    "Invoice v3 first pass is in Figma. I grouped line items by product with a subtotal and a tiny sparkline of daily usage.",
    {
      replies: [
        [
          4,
          "maya",
          "Love the grouping. The sparkline might be too small to read when printed, can we try a bar variant?",
        ],
        [
          9,
          "priya",
          "Bar variant added as option B. Printing looks much better.",
        ],
        [12, "charlie", "B. Finance people like bars."],
      ],
    },
  ],
  [
    13,
    "11:15",
    "maya",
    "Credit balance widget sketches. Big number is the dollar total; the credits count sits underneath so it's never the headline.",
    { rx: [["art", "priya", "charlie"]] },
  ],
  [
    13,
    "15:00",
    "priya",
    "Crit notes from today: tighten the table row height, use tabular numerals for amounts, and don't truncate customer names in the invoice header.",
  ],
  [
    12,
    "09:45",
    "maya",
    "Chloe from Figma replied to our credit balance sketch. She wants remaining credits visible on every workspace page, not only the billing tab.",
  ],
  [
    12,
    "10:05",
    "priya",
    "That means a compact variant for the sidebar. I'll sketch a 40px strip with a progress bar.",
  ],
  [
    12,
    "16:40",
    "maya",
    "Sidebar strip looks great. Making it a shared component so Notion's embed can reuse it.",
    { rx: [["fire", "priya"]] },
  ],
  [
    11,
    "10:20",
    "priya",
    "Empty state for the audit log page: should it explain what's being recorded or just say 'no events yet'?",
    {
      replies: [
        [3, "maya", "Explain it. Compliance people read empty states."],
        [6, "charlie", "Agreed. Keep it to two sentences and link the docs."],
      ],
    },
  ],
  [
    11,
    "14:10",
    "maya",
    "SCIM admin: seat table with a 'Managed by Okta' badge, disabled row actions and an inline sync status. Figma frame is up.",
    {
      attachments: [
        docLink(
          "scim",
          "Configure SCIM provisioning",
          "Connect Okta or Entra ID so seats are created and removed automatically."
        ),
      ],
    },
  ],
  [
    10,
    "09:35",
    "priya",
    "Running a quick poll on invoice totals: show tax on its own row, or fold it into the subtotal? Finance teams at Figma and Notion both asked for separate rows.",
    { rx: [["thumbsup", "maya", "charlie", "tom"]] },
  ],
  [
    10,
    "11:00",
    "maya",
    "Separate row. Also, can we use the currency symbol only on the total? Dollar signs on every line are noise.",
  ],
  [10, "11:25", "priya", "Done. It reads much calmer."],
  [
    10,
    "15:30",
    "daniel",
    "Design question: what happens in the SCIM table when IdP sync fails? I need a state for the API to drive.",
  ],
  [
    10,
    "15:42",
    "maya",
    "Warning banner with the last successful sync time and a 'retry now' button. I'll add the states to the file.",
  ],
  [
    9,
    "10:10",
    "priya",
    "A11y audit of invoice v3: contrast on grey subtotal text is 3.9:1. Bumping to 4.8:1.",
    { rx: [["white_check_mark", "maya"]] },
  ],
  [
    9,
    "13:00",
    "maya",
    "Credit balance widget prototype is clickable. Try the low-credit state, it turns amber under 20% and shows a top-up button.",
  ],
  [
    9,
    "13:25",
    "charlie",
    "Played with it. The top-up button should go to the pricing page for self-serve accounts but open a contact form for enterprise.",
    { rx: [["thumbsup", "maya"]] },
  ],
  [
    8,
    "09:50",
    "priya",
    "Dark mode for invoices: are we doing it? Finance people tend to print, but the dashboard version is dark by default.",
  ],
  [
    8,
    "10:10",
    "maya",
    "Dashboard yes, PDF no. The PDF stays white and print-safe.",
  ],
  [
    8,
    "14:20",
    "maya",
    "Review of the bulk export settings screen: schedule, destination, format, preview of the first 5 rows. Ingrid at Shopify wants a 'test connection' button, which I love.",
    {
      attachments: [
        docLink(
          "bulk-export",
          "Bulk export",
          "Schedule nightly exports of usage events and invoice lines to S3 or GCS."
        ),
      ],
    },
  ],
  [
    7,
    "10:00",
    "priya",
    "Shipped the invoice v3 behind a flag in staging. Seeing it with real data for the first time and it's even better than Figma.",
  ],
  [
    7,
    "10:20",
    "maya",
    "The empty line-item spacing is a bit loose with real data. Sending you a PR comment.",
  ],
  [
    7,
    "16:00",
    "priya",
    "Spacing fixed. I'll record a short Loom for Figma's finance lead.",
    { rx: [["movie_camera", "maya", "sarah"]] },
  ],
  [
    6,
    "10:15",
    "maya",
    "Latest on the pricing page redesign: three tiers, a usage calculator and a compare table. Product wants it before the board meeting.",
  ],
  [
    6,
    "11:40",
    "charlie",
    "Please keep the calculator honest, no hidden asterisks. I'd rather lose a deal than surprise a customer on invoice day.",
    { rx: [["100", "maya", "priya", "sarah"]] },
  ],
  [
    6,
    "15:05",
    "priya",
    "Calculator prototype done, using Notion's hybrid seat + usage example as the demo case.",
  ],
  [
    5,
    "09:30",
    "maya",
    "Crit today at 15:00: pricing page, credit balance widget in dark mode, SCIM admin states.",
  ],
  [
    5,
    "15:55",
    "maya",
    "Crit summary: pricing page copy is too long, widget alert colours need to differ for colour-blind users, SCIM states look done.",
  ],
  [
    4,
    "10:50",
    "priya",
    "I'm starting a component audit: how many different button heights do we have? So far, five.",
  ],
  [
    4,
    "11:10",
    "maya",
    "Five is generous. I counted seven in admin. Let's get to two.",
    { rx: [["laughing", "priya", "daniel"]] },
  ],
  [
    4,
    "14:00",
    "maya",
    "Credit widget shipped to Figma's staging workspace. Chloe left feedback: love the dollar total, wants a link from the widget to the invoice.",
  ],
  [
    3,
    "09:20",
    "priya",
    "New illustration style for empty states: one colour, flat, slightly rough. I'll post three options.",
  ],
  [3, "09:55", "maya", "Option 2. The others look like generic SaaS."],
  [
    3,
    "15:30",
    "priya",
    "Option 2 it is. Illustrating audit log, bulk export and SCIM empty states.",
    { rx: [["art", "maya"]] },
  ],
  [
    2,
    "10:30",
    "maya",
    "Brand refresh for the pricing page: moving the logo lockup to the left and trimming the nav to four items.",
  ],
  [
    2,
    "14:45",
    "priya",
    "I made a new chart colour palette that survives greyscale printing. Check the 'Palette v2' page.",
  ],
  [
    2,
    "14:50",
    "maya",
    "Greyscale test passes. Merging into the design system tomorrow.",
    { rx: [["white_check_mark", "priya"]] },
  ],
  [
    1,
    "10:00",
    "maya",
    "Board deck visuals: I need three charts (MRR growth, usage by customer, request pipeline). @charlie can you send the final numbers by tonight?",
  ],
  [1, "10:12", "charlie", "Sending after the finance check this afternoon."],
  [
    1,
    "16:20",
    "priya",
    "Docs screenshots are all retaken in the new theme. Over 40 images, thank you for the patience.",
  ],
  [
    0,
    "09:10",
    "maya",
    "Morning! Standup note: I'm finishing the pricing page copy pass and then fully on board deck visuals.",
  ],
  [
    0,
    "09:35",
    "priya",
    "I'll own empty states and the print-safe invoice footer. Might ask for crit on Thursday.",
  ],
];
