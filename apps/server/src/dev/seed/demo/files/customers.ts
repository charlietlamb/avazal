import { customerFile } from "./customer";
import type { DemoFolder } from "./types";

export const customersFolder: DemoFolder = {
  name: "Customers",
  files: [
    customerFile({
      company: "nvidia",
      summary:
        "NVIDIA is our largest account and the reference customer for enterprise commitments. Forty internal teams bill AI usage through Brindle, with a pilot that expanded in two quarters. The conversation has moved from features to controls: identity, evidence for auditors and how a single commitment is split across cost centres.",
      commercial: [
        "Annual commitment of $640k, 13% of ARR, renewing next quarter.",
        "Expansion to the remaining 31 teams is conditional on SSO and SCIM.",
        "Executive sponsor on their side is Olive Grant; Ana Ruiz owns the platform relationship.",
        "Shared Slack channel #ext-nvidia is active daily.",
      ],
      risks: [
        "Security sign-off slipping would hold the expansion into the next fiscal year.",
        "Cost-centre drawdown is not scheduled and Olive expects a plan at the QBR.",
        "A single engineer, Daniel, carries both SCIM and Shopify export.",
      ],
      nextSteps: [
        "Daniel merges the SCIM pull request and Keiko runs her checklist.",
        "Tom shares the audit log API schema with Keiko for review.",
        "Sarah drafts the cost-centre drawdown proposal for the QBR.",
        "Charlie confirms the renewal term with Olive.",
      ],
    }),
    customerFile({
      company: "shopify",
      summary:
        "Shopify is our highest-volume customer, generating roughly 400 million usage events and invoice lines a month. They are technical, fast-moving and sensitive to anything that interferes with the Black Friday peak. They use Brindle for partner billing and want the warehouse to be the system of record for analysis.",
      commercial: [
        "Annual commitment of $520k, expanding by a third if bulk export meets their reconciliation needs.",
        "Marcus Bell approves spend; Nina Alvarez runs the day-to-day relationship.",
        "Shared Slack channel #ext-shopify is used by their data and revenue operations teams.",
      ],
      risks: [
        "Bulk export must land before their year-end freeze.",
        "Webhook retry changes shipped during peak season, so we keep a close eye on error rates.",
        "Merchant-level grouping needs product design before engineering can estimate it.",
      ],
      nextSteps: [
        "Daniel finishes the S3 destination and starts dry runs with Ingrid.",
        "Priya sketches merchant-level invoice grouping with Nina.",
        "Sarah schedules a post-peak review of webhook behaviour.",
      ],
    }),
    customerFile({
      company: "figma",
      summary:
        "Figma adopted Brindle for AI credits across design and FigJam. They are a design-forward customer who care about how invoices and dashboards read, and they have shaped our invoice layout more than anyone else.",
      commercial: [
        "Annual commitment of $310k on the Scale pack with a growth clause.",
        "Ben Carter holds the budget; Chloe Martin leads the AI engineering team.",
        "Both requests are in review and due this week.",
      ],
      risks: [
        "Two design-sensitive releases land together, so QA time is tight.",
        "Chloe wants a dollar total on every dashboard view and we show it on only two.",
      ],
      nextSteps: [
        "Maya closes the credit balance pull request after Chloe's review.",
        "Priya ships invoice layout v3 and sends Ben a sample PDF.",
        "Sarah asks Figma for a reference quote for the website.",
      ],
    }),
    customerFile({
      company: "apple",
      summary:
        "Apple is a strategic account with a long security process. Their services infrastructure team is ready to buy, but procurement and privacy review gate everything. Residency is the headline request and the supplier questionnaire is the immediate dependency.",
      commercial: [
        "Proposed annual commitment of $450k, subject to supplier review.",
        "Victor Almeida runs procurement; Helena Brooks sponsors the program internally.",
        "Nathan Cole signs off on privacy, and nothing proceeds without him.",
      ],
      risks: [
        "The 212-question security questionnaire is due in three days.",
        "EU residency has a dependency on regional encryption keys that is not yet staged.",
        "Procurement cycles are slow, so slippage compounds.",
      ],
      nextSteps: [
        "Charlie submits the completed questionnaire to Victor.",
        "Tom confirms the EU region plan and shares the attestation draft with Nathan.",
        "Sarah books a weekly check-in with Helena until contract signature.",
      ],
    }),
    customerFile({
      company: "microsoft",
      summary:
        "Microsoft is a partnership-led opportunity. Samir Haddad's Azure AI team wants customers to burn down their Azure commitment on Brindle-metered usage, which makes the Marketplace metering integration the entire deal.",
      commercial: [
        "No contract yet. Beatriz Costa is running procurement in parallel.",
        "Potential co-sell motion through the Azure Marketplace.",
      ],
      risks: [
        "Marketplace metering is a large piece of work with no committed revenue.",
        "Certification timelines are outside our control.",
      ],
      nextSteps: [
        "Tom scopes the metering integration and an estimate for Samir.",
        "Charlie decides whether to commit engineering before a contract.",
      ],
    }),
    customerFile({
      company: "openai",
      summary:
        "OpenAI uses Brindle to prepay and meter customer credits for a developer product. Their needs are latency-sensitive: they want to know within a minute when a customer is about to run out.",
      commercial: [
        "Annual commitment of $280k.",
        "Hannah Lee owns budget; Owen Fletcher is the day-to-day engineering contact.",
      ],
      risks: [
        "Latency target is aggressive and relies on the new usage pipeline.",
        "Owen has asked for a dedicated escalation path during launches.",
      ],
      nextSteps: [
        "Daniel finishes the evaluator and runs a dark launch.",
        "Sarah sets up an escalation rota with Owen.",
      ],
    }),
    customerFile({
      company: "notion",
      summary:
        "Notion is launching an AI add-on and wants one invoice that mixes seats with metered usage. They are the design partner for our hybrid pricing model.",
      commercial: [
        "Annual commitment of $190k with expansion tied to launch volume.",
        "Sofia Marin approves spend; Leo Fontaine owns monetisation.",
      ],
      risks: [
        "Launch date is fixed and the pricing simulator is not yet built.",
        "Rollover rules are undecided.",
      ],
      nextSteps: [
        "Charlie walks Leo through the simulator mock.",
        "Daniel scopes pooled allowance in the rating engine.",
      ],
    }),
  ],
};
