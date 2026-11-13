import type { Capabilities, HarnessId } from "./harness";

export interface SlackApp {
  readonly appId: string;
  readonly sessionLink: RegExp;
}

export interface HarnessInfo {
  readonly capabilities: Capabilities;
  readonly keyHelp: string;
  readonly keyPrefix: string;
  readonly name: string;
  readonly picture: string;
  readonly privateThreads: boolean;
  readonly slackApp: SlackApp | null;
  readonly targetLabel: string;
}

export const HARNESS_INFO: Readonly<Record<HarnessId, HarnessInfo>> = {
  capy: {
    name: "Capy",
    picture: "capy7m2k9q4x",
    privateThreads: true,
    slackApp: null,
    keyPrefix: "capy_",
    keyHelp: "https://docs.capy.ai/api-reference/authentication",
    targetLabel: "Project",
    capabilities: {
      transport: "stream",
      delivery: ["steer", "queue", "interrupt"],
      steps: true,
    },
  },
  devin: {
    name: "Devin",
    picture: "d3vn8k2m5q7r",
    privateThreads: false,
    slackApp: {
      appId: "A06A3TU8H39",
      sessionLink:
        /^https:\/\/app\.devin\.ai\/sessions\/([0-9a-f]{32})(?:[/?#]|$)/,
    },
    keyPrefix: "cog_",
    keyHelp: "https://docs.devin.ai/api-reference/v3/usage-examples",
    targetLabel: "Repository",
    capabilities: { transport: "poll", delivery: ["steer"], steps: false },
  },
  claude: {
    name: "Claude",
    picture: "c7a2d3e8k4m9",
    privateThreads: false,
    slackApp: null,
    keyPrefix: "sk-ant-",
    keyHelp: "https://platform.claude.com/settings/keys",
    targetLabel: "Environment",
    capabilities: {
      transport: "stream",
      delivery: ["queue", "interrupt"],
      steps: true,
    },
  },
  fake: {
    name: "Scripted",
    picture: "f4k3s9r2p7q1",
    privateThreads: false,
    slackApp: {
      appId: "A0SCRIPTED",
      sessionLink: /^https:\/\/agents\.avazal\.test\/runs\/([\w-]+)(?:[/?#]|$)/,
    },
    keyPrefix: "fake_",
    keyHelp: "https://avazal.com",
    targetLabel: "Script",
    capabilities: {
      transport: "stream",
      delivery: ["steer", "queue"],
      steps: true,
    },
  },
};

const HARNESS_IDS = Object.keys(HARNESS_INFO) as readonly HarnessId[];

export const recogniseKey = (key: string): HarnessId | null =>
  HARNESS_IDS.find((id) => key.startsWith(HARNESS_INFO[id].keyPrefix)) ?? null;
