import type { HarnessId } from "@avazal/harnesses/schema/harness";
import type { Provider } from "../connections/access";

export interface SlackApp {
  readonly appId: string | null;
  readonly sessionLink: RegExp;
}

export interface HarnessInfo {
  readonly captains: boolean;
  readonly name: string;
  readonly picture: string;
  readonly plan?: string;
  readonly privateThreads: boolean;
  readonly provider: Provider;
  readonly slackApp: SlackApp | null;
  readonly targetLabel: string;
  readonly web?: string;
}

export const HARNESS_INFO: Readonly<Record<HarnessId, HarnessInfo>> = {
  capy: {
    name: "Capy",
    picture: "capy7m2k9q4x",
    provider: "capy",
    privateThreads: true,
    slackApp: {
      appId: null,
      sessionLink:
        /^https:\/\/(?:www\.)?capy\.ai\/thread\/(jam_[0-9A-Za-z]+)(?:[/?#]|$)/,
    },
    targetLabel: "Project",
    captains: true,
  },
  cursor: {
    name: "Cursor",
    picture: "cvrs7r2k4m9q",
    provider: "cursor",
    privateThreads: false,
    slackApp: {
      appId: null,
      sessionLink:
        /^https:\/\/(?:www\.)?cursor\.com\/agents(?:\/|\?(?:[^#]*&)?id=)([\w-]+)(?:[/?&#]|$)/,
    },
    targetLabel: "Repository",
    captains: false,
  },
  devin: {
    name: "Devin",
    picture: "d3vn8k2m5q7r",
    provider: "devin",
    privateThreads: false,
    slackApp: {
      appId: "A06A3TU8H39",
      sessionLink:
        /^https:\/\/app\.devin\.ai\/sessions\/([0-9a-f]{32})(?:[/?#]|$)/,
    },
    targetLabel: "Repository",
    captains: false,
  },
  claude: {
    name: "Claude Code",
    picture: "c7a2d3e8k4m9",
    plan: "Claude",
    web: "https://claude.ai/code",
    provider: "anthropic",
    privateThreads: false,
    slackApp: {
      appId: null,
      sessionLink:
        /^https:\/\/claude\.ai\/code\/((?:session|cse)_[\w-]+)(?:[/?#]|$)/,
    },
    targetLabel: "Environment",
    captains: false,
  },
  codex: {
    name: "Codex",
    picture: "cdx3w8p2k6m4",
    plan: "ChatGPT",
    web: "https://chatgpt.com/codex",
    provider: "openai",
    privateThreads: false,
    slackApp: {
      appId: null,
      sessionLink:
        /^https:\/\/chatgpt\.com\/codex\/(?:cloud\/)?tasks\/(task_[\w-]+)(?:[/?#]|$)/,
    },
    targetLabel: "Environment",
    captains: false,
  },
  hoplite: {
    name: "Hoplite",
    picture: "h0p7l2t5k9m3",
    provider: "hoplite",
    privateThreads: false,
    slackApp: {
      appId: null,
      sessionLink:
        /^https:\/\/app\.hoplite\.sh\/threads\/([0-9A-Za-z_-]+)(?:[/?#]|$)/,
    },
    targetLabel: "Project",
    captains: false,
  },
  fake: {
    name: "Scripted",
    picture: "f4k3s9r2p7q1",
    provider: "fake",
    privateThreads: false,
    slackApp: {
      appId: "A0SCRIPTED",
      sessionLink: /^https:\/\/agents\.avazal\.test\/runs\/([\w-]+)(?:[/?#]|$)/,
    },
    targetLabel: "Script",
    captains: true,
  },
};

export const HARNESS_IDS = Object.keys(HARNESS_INFO) as readonly HarnessId[];
