import { story } from "../kit";
import { tally as t } from "../orgs";

export const addressed = [
  story(
    {
      id: "pay-addressed-01",
      org: "tallyrail",
      title: "Customer revenue chart on the customer page",
      family: "vague-replies",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "paraphrase-only", "vague-reply"],
    },
    [
      t.pr(1103, "tomas", "11-24 10:05", "paraphrase", {
        title: "Monthly revenue chart on the customer detail page",
        body: "Adds a bar chart of invoiced revenue per month to the customer page, last 12 months, from the invoices table. Empty months render as zero bars.",
        branch: "tomas/customer-revenue-chart",
        files: 5,
        adds: 212,
        dels: 18,
        commits: 2,
        reviewers: ["raj"],
        labels: ["dashboard"],
      }),
      t.push(
        1103,
        "tomas",
        "11-24 13:20",
        "handle customers with credit notes in the chart",
        ["src/customers/revenue-chart.tsx"]
      ),
      t.say(
        "eng",
        "priya",
        "11-24 13:27:47",
        "paraphrase",
        "im pretty sure this wont work for customers with no invoices yet, the revenue chart on the customer page divides by the first month"
      ),
      t.say(
        "eng",
        "mia",
        "11-24 13:31:14",
        "vague",
        "@raj can u check on this one? the customer revenue chart thing"
      ),
      t.say("eng", "raj", "11-24 13:31:32", "none", "sure"),
    ]
  ),
];
