import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";

export const spendAlertsPrd = prdFile({
  slug: "spend-alerts",
  request: "openaiAlerts",
  alsoRequestedBy: ["hannah"],
  problem: `${external.owen.name} builds billing at OpenAI. Their customers prepay for credits and a runaway job can exhaust a balance in minutes. Brindle's alerts run on an hourly batch, so a customer learns about an empty balance after their API keys have already failed. ${external.hannah.name} says customer support receives dozens of tickets a week that begin with "we ran out of credits and nobody told us".`,
  goals: [
    "Alert within 60 seconds when a balance crosses a configured threshold.",
    "Support thresholds as a percentage of a prepaid pack or an absolute amount.",
    "Deliver by email, Slack, webhook and in-app banner.",
    "Never send the same alert twice for one crossing.",
  ],
  nonGoals: [
    "Predictive forecasting of when a balance will run out.",
    "Automatic top-up purchases. That ships with hybrid pricing.",
    "Per-user alert preferences.",
  ],
  stories: [
    `As ${external.owen.name}, I register a webhook that fires at 80% and 100% of every customer's balance.`,
    "As a finance manager, I get a Slack message when a team burns through half a pack in a day.",
    "As a developer, I see a banner in the dashboard before my keys are throttled.",
    "As support, I can see every alert a customer received and when.",
  ],
  functional: [
    "Thresholds are configured per workspace, with defaults at 50, 80 and 100 percent.",
    "The usage pipeline evaluates thresholds on every balance change, not on a schedule.",
    "Alerts are deduplicated by threshold and billing period, and rearm after a top-up.",
    "Webhook deliveries are signed, retried with backoff and visible in a delivery log.",
    "Quiet hours can delay email but never webhooks.",
    "Alert history is stored for 90 days and written to the audit log.",
  ],
  nonFunctional: [
    "End-to-end latency from usage event to delivery under 60 seconds at p99.",
    "At-least-once delivery with idempotency keys on webhooks.",
    "Handles 20,000 balance changes per second without lag.",
    "Alert evaluation is isolated so failures never block usage ingestion.",
  ],
  metrics: [
    ["Alert latency p99", "Under 60 seconds"],
    ["Out-of-credit tickets at OpenAI", "Down 70%"],
    ["Duplicate alerts", "Under 0.1%"],
    [
      "Customers with at least one alert configured",
      "60% of paying workspaces",
    ],
  ],
  rollout: [
    "Week 1: evaluator in the usage pipeline, dark launch with logging only.",
    "Week 2: webhook and email delivery for the OpenAI test workspace.",
    "Week 3: Slack and in-app banner, delivery log UI.",
    "Week 4: general availability and migration of existing hourly alerts.",
  ],
  openQuestions: [
    "Do we count pending, not yet invoiced usage against the balance?",
    "How do we handle credits that expire mid-period?",
    "Should webhooks include the customer's remaining runway estimate?",
  ],
});
