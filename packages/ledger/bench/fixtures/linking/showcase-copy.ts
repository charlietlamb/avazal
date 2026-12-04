export const showcaseCopy = {
  ticket: {
    key: "BIL-318",
    title: "Let finance skip tax on an invoice",
    body: "Finance needs to issue an invoice with no tax line for customers who are exempt. Today the only way is to edit the draft by hand.",
  },
  pr: {
    number: 6812,
    title: "Add tax exemption switch to invoice finalization",
    body: "Adds an exemption switch to the finalize step so the invoice is generated without a tax line. The switch is off by default and the tax region comes from the customer's saved address.",
    headRef: "charlie/invoice-tax-exemption",
  },
  video: {
    name: "Screen Recording 2026-06-16 at 11.31.40.mov",
    title: "After (PR 6812)",
    mimetype: "video/quicktime",
  },
  root: "Reworked how an invoice gets finalized. Walkthrough attached, would love eyes on it before I merge.",
  ask: "This works for me. Can we add a way to bypass tax for an invoice? Finance keeps asking for it.",
  ack: "adding",
  followUp:
    "Can we move the setting into a tax section on the previous page and prefill it with the customer's address?",
  decoy: {
    title: "Tighten spacing in the settings sidebar",
    body: "Tightens the sidebar rows and aligns the section headers. No behavior change.",
    headRef: "jordan/sidebar-spacing",
  },
} as const;
