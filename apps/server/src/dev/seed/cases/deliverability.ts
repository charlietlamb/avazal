import { deliveryStatus, plain, report } from "../mime";
import { TEST_OWNER } from "../people";
import { person, type SeedThread } from "../seed-case";

const gone = person("Priya Shah", "priya@northwind-old.example");
const mailerDaemon = person(
  "Mail Delivery Subsystem",
  "mailer-daemon@googlemail.com"
);
const maya = person("Maya Okafor", "maya@contoso.example");
const mayaChen = person("Maya Chen", "maya@northwind.vc");
const outlook = person("Microsoft Outlook", "postmaster@outlook.com");

const bouncedSend: SeedThread = {
  subject: "Catching up after the offsite",
  triage: "other",
  messages: [
    {
      from: TEST_OWNER,
      to: [gone],
      ago: "3 days",
      text: "Hi Priya, it was great to see you at the offsite. Are you free for a call next week?",
    },
    {
      from: mailerDaemon,
      to: [TEST_OWNER],
      ago: "71 hours",
      mime: {
        snippet: `Address not found Your message wasn't delivered to ${gone.email}`,
        payload: report(
          plain(
            `** Address not found **\r\n\r\nYour message wasn't delivered to ${gone.email} because the address couldn't be found, or is unable to receive mail.`
          ),
          deliveryStatus([
            { "Reporting-MTA": "dns; googlemail.com" },
            {
              "Final-Recipient": `rfc822; ${gone.email}`,
              Action: "failed",
              Status: "5.1.1",
              "Diagnostic-Code":
                "smtp; 550-5.1.1 The email account that you tried to reach does not exist.",
            },
          ])
        ),
      },
    },
  ],
};

const policyRejection: SeedThread = {
  subject: "Following up on the pilot",
  triage: "other",
  messages: [
    {
      from: TEST_OWNER,
      to: [maya],
      ago: "3 days",
      text: "Hi Maya, following up on the pilot. Shall we pick a start date?",
    },
    {
      from: outlook,
      to: [TEST_OWNER],
      ago: "70 hours",
      mime: {
        snippet: `Your message to ${maya.email} couldn't be delivered.`,
        payload: report(
          plain(`Your message to ${maya.email} couldn't be delivered.`),
          deliveryStatus([
            { "Reporting-MTA": "dns;AM0PR02MB1234.eurprd02.prod.outlook.com" },
            {
              "Final-Recipient": `rfc822;${maya.email}`,
              Action: "failed",
              Status: "5.7.515",
              "Diagnostic-Code":
                "smtp;550 5.7.515 Access denied, sending domain avazal.test doesn't meet the required authentication level.",
            },
          ])
        ),
      },
    },
  ],
};

const filedAsSpam: SeedThread = {
  subject: "Updated term sheet",
  triage: "other",
  spam: true,
  messages: [
    {
      from: mayaChen,
      to: [TEST_OWNER],
      ago: "5 hours",
      unread: true,
      text: "Hi Charlie, attached is the updated term sheet with the changes we discussed. Let me know if anything looks off.",
    },
  ],
};

export const DELIVERABILITY: readonly SeedThread[] = [
  bouncedSend,
  policyRejection,
  filedAsSpam,
];
