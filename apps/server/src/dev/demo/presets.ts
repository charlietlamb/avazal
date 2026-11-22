import type {
  DemoArgs,
  DemoEvent,
  DemoStoryStep,
} from "@avazal/schema/dev/demo-triggers";
import { daniel, marcus, maya } from "../seed/people";
import type { Person } from "../seed/seed-case";

interface Preset {
  readonly args: DemoArgs;
  readonly label: string;
}

interface Story {
  readonly label: string;
  readonly steps: readonly DemoStoryStep[];
}

const address = (who: Person) => `${who.name} <${who.email}>`;

export const DEMO_EVENT_LABELS: Readonly<Record<DemoEvent, string>> = {
  email: "Inbound email",
  message: "Slack channel message",
  reply: "Slack thread reply",
  dm: "Slack DM",
  reaction: "Slack reaction",
  typing: "Slack typing",
  edit: "Slack edit",
  file: "Slack file",
};

export const DEMO_PRESETS: Readonly<
  Record<DemoEvent, Readonly<Record<string, Preset>>>
> = {
  email: {
    "term-sheet": {
      label: "Investor asks about the term sheet",
      args: {
        from: address(maya),
        subject: "Revised term sheet",
        body: "Hi Charlie,\n\nThe partners at Northwind met this morning and we'd like to move forward. The revised term sheet is in the data room, with the changes we discussed on pro rata and the board seat.\n\nCould you review it before Friday? Happy to jump on a call Thursday afternoon if that's easier.\n\nBest,\nMaya",
        draft:
          "Hi Maya,\n\nThat's great news, thank you. The changes on pro rata and the board seat look right to me, and I'm happy to move forward on that basis.\n\nA quick call would help. Could you send a couple of slots on Thursday afternoon?\n\nBest,\nCharlie",
      },
    },
    "rollout-slip": {
      label: "Customer flags a slipping rollout",
      args: {
        from: address(daniel),
        subject: "Depot rollout timing",
        body: "Hi Charlie,\n\nQuick one: two of our depots can't take the new scanners until the 18th. Can we push their go-live by a week without changing the pilot dates for everyone else?\n\nThanks,\nDaniel",
        draft:
          "Hi Daniel,\n\nNo problem. Let's move those two depots to the 18th and keep everyone else on the current pilot dates.\n\nBest,\nCharlie",
      },
    },
    "board-digest": {
      label: "Newsletter lands in Updates",
      args: {
        from: address(marcus),
        subject: "Lumen Health monthly: what we shipped in October",
        body: "Hi all,\n\nThis month we rolled out patient messaging to three new clinics, cut onboarding time by 40% and hired our first ops lead.\n\nRead the full update on our blog.\n\nMarcus",
        kind: "newsletter",
      },
    },
  },
  message: {
    "term-sheet-heads-up": {
      label: "#leadership: Tom flags the term sheet",
      args: {
        channel: "#leadership",
        from: "Tom Becker",
        text: "Northwind just sent over the revised term sheet. Can we go through it before Friday?",
      },
    },
    "acme-signed": {
      label: "#customers: Acme signs",
      args: {
        channel: "#customers",
        from: "Sarah Kim",
        text: "Acme just signed the annual plan. 120 seats, starting next month.",
      },
    },
    "deploy-green": {
      label: "#eng: deploy is green",
      args: {
        channel: "#eng",
        from: "Daniel Ortiz",
        text: "Deploy is green. Shipping the inbox rewrite to everyone at 4pm.",
      },
    },
  },
  reply: {
    "pull-metrics": {
      label: "#leadership: Sarah replies in thread",
      args: {
        channel: "#leadership",
        from: "Sarah Kim",
        text: "I'll pull the pilot metrics so we have numbers ready for the call.",
      },
    },
    "onboarding-pack": {
      label: "#customers: Tom replies in thread",
      args: {
        channel: "#customers",
        from: "Tom Becker",
        text: "Huge. I'll get the onboarding pack to them tonight.",
      },
    },
    "rollout-plan": {
      label: "#eng: Tom replies in thread",
      args: {
        channel: "#eng",
        from: "Tom Becker",
        text: "Nice work. I'll post the release notes once it's out.",
      },
    },
  },
  dm: {
    "maya-review": {
      label: "Maya asks for a quick review",
      args: {
        from: "Maya Chen",
        text: "Got 10 minutes before the board call? Want to show you the new onboarding flow.",
      },
    },
    "sarah-renewal": {
      label: "Sarah shares a renewal",
      args: {
        from: "Sarah Kim",
        text: "Harbor wants to expand to the EU team. Can I offer them the same discount?",
      },
    },
    "daniel-blocked": {
      label: "Daniel needs a decision",
      args: {
        from: "Daniel Ortiz",
        text: "Blocked on the Meridian export format. CSV or XLSX?",
      },
    },
  },
  reaction: {
    "tada-customers": {
      label: "Tom reacts 🎉 in #customers",
      args: { channel: "#customers", from: "Tom Becker", emoji: "tada" },
    },
    "rocket-eng": {
      label: "Maya reacts 🚀 in #eng",
      args: { channel: "#eng", from: "Maya Chen", emoji: "rocket" },
    },
    "eyes-leadership": {
      label: "Sarah reacts 👀 in #leadership",
      args: { channel: "#leadership", from: "Sarah Kim", emoji: "eyes" },
    },
  },
  typing: {
    "sarah-leadership": {
      label: "Sarah is typing in #leadership",
      args: { channel: "#leadership", from: "Sarah Kim", seconds: "4" },
    },
    "maya-dm": {
      label: "Maya is typing in your DM",
      args: { channel: "Maya Chen", from: "Maya Chen", seconds: "4" },
    },
    "tom-customers": {
      label: "Tom is typing in #customers",
      args: { channel: "#customers", from: "Tom Becker", seconds: "4" },
    },
  },
  edit: {
    "acme-time": {
      label: "Sarah adds a time to her #customers message",
      args: {
        channel: "#customers",
        from: "Sarah Kim",
        text: "Acme wants a call about overage pricing. Anyone free Thursday at 2pm?",
      },
    },
    "deploy-time": {
      label: "Daniel corrects the deploy time",
      args: {
        channel: "#eng",
        from: "Daniel Ortiz",
        text: "Deploy is green. Shipping the inbox rewrite to everyone at 5pm (pushed an hour).",
      },
    },
  },
  file: {
    "onboarding-mocks": {
      label: "Priya shares mocks in #design",
      args: {
        channel: "#design",
        from: "Priya Raman",
        text: "New onboarding mocks, feedback welcome",
        name: "onboarding-v3.png",
      },
    },
    "pilot-dashboard": {
      label: "Sarah shares a dashboard in #customers",
      args: {
        channel: "#customers",
        from: "Sarah Kim",
        text: "Pilot usage this week",
        name: "pilot-usage.png",
      },
    },
  },
};

export const DEMO_STORIES: Readonly<Record<string, Story>> = {
  "investor-ping": {
    label: "Investor email, Slack ping, thread reply",
    steps: [
      { afterMs: 0, event: "email", preset: "term-sheet" },
      { afterMs: 6000, event: "message", preset: "term-sheet-heads-up" },
      { afterMs: 4000, event: "typing", preset: "sarah-leadership" },
      { afterMs: 4000, event: "reply", preset: "pull-metrics" },
    ],
  },
  "customer-win": {
    label: "Customer win in #customers",
    steps: [
      { afterMs: 0, event: "message", preset: "acme-signed" },
      { afterMs: 2500, event: "reaction", preset: "tada-customers" },
      { afterMs: 2000, event: "typing", preset: "tom-customers" },
      { afterMs: 4000, event: "reply", preset: "onboarding-pack" },
    ],
  },
  "busy-morning": {
    label: "A burst of mail and DMs",
    steps: [
      { afterMs: 0, event: "email", preset: "rollout-slip" },
      { afterMs: 3000, event: "typing", preset: "maya-dm" },
      { afterMs: 4000, event: "dm", preset: "maya-review" },
      { afterMs: 3000, event: "email", preset: "board-digest" },
    ],
  },
};
