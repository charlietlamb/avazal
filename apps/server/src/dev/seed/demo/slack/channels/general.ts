import type { Entry } from "../script";

export const general: readonly Entry[] = [
  [
    14,
    "09:05",
    "charlie",
    "Morning all. Three weeks to the board meeting, so this fortnight is about shipping what our biggest customers asked for and getting the numbers clean.",
    {
      pin: true,
      rx: [
        ["rocket", "maya", "daniel", "tom"],
        ["eyes", "priya"],
      ],
    },
  ],
  [
    14,
    "09:40",
    "tom",
    "Reminder that standup moves to 10:15 this week while the Lisbon folks are travelling.",
  ],
  [
    13,
    "10:20",
    "sarah",
    "Quick win to start the week: Airbnb signed off on multi-currency invoices. EUR, GBP and JPY all reconcile.",
    {
      rx: [
        ["tada", "charlie", "maya", "daniel", "priya", "tom"],
        ["airplane", "daniel"],
      ],
    },
  ],
  [
    13,
    "14:02",
    "maya",
    "Design crit is at 15:00 today, bring anything half-finished. Invoice layout v3 gets the first slot.",
  ],
  [
    12,
    "09:15",
    "priya",
    "Coffee machine on the 2nd floor is fixed. Please do not feed it the cheap beans again.",
  ],
  [
    12,
    "11:30",
    "charlie",
    "Welcome to the company-wide numbers thread. MRR is up 14% on the month, mostly from usage overage at the AI-native accounts. Details in {ch:leadership}.",
    {
      rx: [["chart_with_upwards_trend", "tom", "sarah", "maya"]],
      replies: [
        [
          6,
          "tom",
          "Overage is lumpy though. Two of the biggest are on committed spend and will flatten out in December.",
        ],
        [
          14,
          "charlie",
          "Agreed, that's why the drawdown work for NVIDIA matters. It makes the commit predictable for us as well.",
        ],
      ],
    },
  ],
  [
    11,
    "09:30",
    "tom",
    "On-call rotation for next week is posted in the pinned doc. @daniel you're primary, I'm backup.",
  ],
  [
    11,
    "16:45",
    "daniel",
    "Friday deploy freeze starts at 16:00 as usual. Anything not merged by then waits until Monday.",
  ],
  [
    10,
    "10:00",
    "sarah",
    "Customer success office hours are open again on Thursdays, 14:00 to 16:00. Bring your weirdest invoice questions.",
  ],
  [
    10,
    "13:20",
    "maya",
    "New brand colours are live in the design library. If a screen still looks teal, it's stale.",
    {
      rx: [
        ["art", "priya", "charlie"],
        ["white_check_mark", "daniel"],
      ],
    },
  ],
  [
    9,
    "09:10",
    "tom",
    "Offsite is booked: 12 to 14 March, Lisbon. Flights go out on Monday, please reply here if you have dietary needs.",
  ],
  [
    9,
    "09:18",
    "priya",
    "Vegetarian here, and I will fight anyone who says pastel de nata does not count as a meal.",
  ],
  [
    9,
    "15:30",
    "charlie",
    "Shoutout to @daniel and @tom for getting the proration fix out without a single customer complaint. {pr:proration} is merged and live.",
    {
      rx: [
        ["clap", "maya", "priya", "sarah", "tom"],
        ["rocket", "sarah"],
      ],
    },
  ],
  [
    8,
    "10:05",
    "sarah",
    "Heads up: Shopify is hitting peak season prep already, expect more tickets from their data team this week.",
  ],
  [
    8,
    "12:00",
    "maya",
    "Lunch and learn on Thursday: Priya walks through how the credit balance widget went from sketch to prototype. Pizza provided.",
    { rx: [["pizza", "daniel", "tom", "priya"]] },
  ],
  [
    7,
    "09:45",
    "tom",
    "Security training is due Friday for everyone. It's twenty minutes and the fake phishing email is very obviously fake this year.",
  ],
  [
    7,
    "14:10",
    "charlie",
    "Two investor updates went out this morning. a16z and Sequoia both confirmed they'll be in the room for the board meeting.",
  ],
  [
    6,
    "09:20",
    "daniel",
    "Tiny PSA: if the staging database looks empty, it's because I truncated it for the SCIM load test. Sorry, it's refilling now.",
  ],
  [
    6,
    "17:05",
    "priya",
    "Anyone going to the design meetup on Wednesday evening? I'll have a few spare tickets.",
    { rx: [["raised_hand", "maya"]] },
  ],
  [
    5,
    "10:30",
    "sarah",
    "Renewal win: Figma extended for another year and added two workspaces. Kudos to @maya and @priya for the invoice v3 work, it came up on the call twice.",
    {
      rx: [
        ["tada", "charlie", "maya", "priya", "tom", "daniel"],
        ["sparkles", "maya"],
      ],
    },
  ],
  [
    5,
    "15:00",
    "tom",
    "Reminder: expense reports for October are due Friday. Ramp will start nagging you tomorrow.",
  ],
  [
    4,
    "09:00",
    "charlie",
    "Short week for me, I'm travelling Thursday for the Apple security review. Daniel and Tom have decision rights on anything engineering.",
    { rx: [["airplane", "sarah", "maya"]] },
  ],
  [
    4,
    "11:15",
    "maya",
    "Figma file for the credit balance widget is public to the company now. Please leave comments in the file, not DMs.",
  ],
  [
    3,
    "09:40",
    "daniel",
    "SCIM endpoints are green in staging. Okta sandbox provisioned 40 users in under a minute.",
  ],
  [
    3,
    "09:44",
    "charlie",
    "That's the news I wanted this morning. Let's get it in front of Keiko this week.",
    { rx: [["fire", "daniel", "tom"]] },
  ],
  [
    3,
    "16:20",
    "sarah",
    "We crossed 100 open accounts in the pilot programme. Time to give the pilot programme a better name.",
  ],
  [
    2,
    "10:10",
    "priya",
    "Poll: invoice footer wording. A) Questions? Talk to a human. B) Need help? We're here. React with 🅰️ or 🅱️.",
    {
      rx: [
        ["a", "maya", "sarah"],
        ["b", "daniel", "charlie", "tom"],
      ],
    },
  ],
  [
    2,
    "13:00",
    "tom",
    "Congratulations to Maya on one year at Brindle. She joined when the billing UI was a single table.",
  ],
  [
    2,
    "13:03",
    "maya",
    "Thank you! It's still a lot of tables, but the tables are much nicer now.",
    { rx: [["heart", "tom", "charlie", "daniel", "priya", "sarah"]] },
  ],
  [
    1,
    "09:25",
    "charlie",
    "Board prep sync tomorrow at 16:00. If you own a number in the deck, make sure it's in the shared sheet by tonight.",
  ],
  [
    1,
    "12:40",
    "sarah",
    "Friendly reminder that Thursday is Thanksgiving for our US customers, so expect very quiet inboxes and a very busy Friday.",
  ],
  [
    0,
    "08:55",
    "daniel",
    "Morning. CI is green on main and the nightly export finished in 41 minutes, down from 58.",
  ],
  [0, "09:00", "tom", "Nice one. Standup in 15."],
];
