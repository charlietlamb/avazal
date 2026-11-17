import type { Capabilities, HarnessId } from "./harness";

export interface SlackApp {
  readonly appId: string | null;
  readonly mirror: boolean;
  readonly sessionLink: RegExp;
}

export interface ApiKey {
  readonly help: string;
  readonly prefixes: readonly [string, ...string[]];
}

export interface HarnessInfo {
  readonly capabilities: Capabilities;
  readonly key: ApiKey | null;
  readonly name: string;
  readonly picture: string;
  readonly privateThreads: boolean;
  readonly runSecrets: boolean;
  readonly slackApp: SlackApp | null;
  readonly targetLabel: string;
}

const MIRRORED: Capabilities = {
  transport: "poll",
  delivery: ["queue"],
  steps: false,
};

export const HARNESS_INFO: Readonly<Record<HarnessId, HarnessInfo>> = {
  capy: {
    name: "Capy",
    picture: "capy7m2k9q4x",
    privateThreads: true,
    runSecrets: true,
    slackApp: {
      appId: null,
      mirror: false,
      sessionLink:
        /^https:\/\/(?:www\.)?capy\.ai\/thread\/(jam_[0-9A-Za-z]+)(?:[/?#]|$)/,
    },
    key: {
      prefixes: ["capy_"],
      help: "https://docs.capy.ai/api-reference/authentication",
    },
    targetLabel: "Project",
    capabilities: {
      transport: "stream",
      delivery: ["steer", "queue", "interrupt"],
      steps: true,
    },
  },
  cursor: {
    name: "Cursor",
    picture: "cvrs7r2k4m9q",
    privateThreads: false,
    runSecrets: true,
    slackApp: {
      appId: null,
      mirror: false,
      sessionLink:
        /^https:\/\/(?:www\.)?cursor\.com\/agents(?:\/|\?(?:[^#]*&)?id=)([\w-]+)(?:[/?&#]|$)/,
    },
    key: {
      prefixes: ["cursor_", "key_"],
      help: "https://cursor.com/dashboard/api",
    },
    targetLabel: "Repository",
    capabilities: {
      transport: "stream",
      delivery: ["queue", "steer"],
      steps: true,
    },
  },
  devin: {
    name: "Devin",
    picture: "d3vn8k2m5q7r",
    privateThreads: false,
    runSecrets: true,
    slackApp: {
      appId: "A06A3TU8H39",
      mirror: false,
      sessionLink:
        /^https:\/\/app\.devin\.ai\/sessions\/([0-9a-f]{32})(?:[/?#]|$)/,
    },
    key: {
      prefixes: ["cog_"],
      help: "https://docs.devin.ai/api-reference/v3/usage-examples",
    },
    targetLabel: "Repository",
    capabilities: { transport: "poll", delivery: ["steer"], steps: false },
  },
  claude: {
    name: "Claude",
    picture: "c7a2d3e8k4m9",
    privateThreads: false,
    runSecrets: true,
    slackApp: {
      appId: null,
      mirror: true,
      sessionLink:
        /^https:\/\/claude\.ai\/code\/((?:session|cse)_[\w-]+)(?:[/?#]|$)/,
    },
    key: {
      prefixes: ["sk-ant-"],
      help: "https://platform.claude.com/settings/keys",
    },
    targetLabel: "Environment",
    capabilities: {
      transport: "stream",
      delivery: ["queue", "interrupt"],
      steps: true,
    },
  },
  codex: {
    name: "Codex",
    picture: "cdx3w8p2k6m4",
    privateThreads: false,
    runSecrets: false,
    slackApp: {
      appId: null,
      mirror: true,
      sessionLink:
        /^https:\/\/chatgpt\.com\/codex\/(?:cloud\/)?tasks\/(task_[\w-]+)(?:[/?#]|$)/,
    },
    key: null,
    targetLabel: "Environment",
    capabilities: MIRRORED,
  },
  fake: {
    name: "Scripted",
    picture: "f4k3s9r2p7q1",
    privateThreads: false,
    runSecrets: true,
    slackApp: {
      appId: "A0SCRIPTED",
      mirror: false,
      sessionLink: /^https:\/\/agents\.avazal\.test\/runs\/([\w-]+)(?:[/?#]|$)/,
    },
    key: { prefixes: ["fake_"], help: "https://avazal.com" },
    targetLabel: "Script",
    capabilities: {
      transport: "stream",
      delivery: ["steer", "queue"],
      steps: true,
    },
  },
};

export const HARNESS_IDS = Object.keys(HARNESS_INFO) as readonly HarnessId[];

export const isMirrored = (harness: HarnessId, credentialId: string | null) =>
  credentialId === null && HARNESS_INFO[harness].slackApp?.mirror === true;

export const deliveriesOf = (
  harness: HarnessId,
  credentialId: string | null
) =>
  isMirrored(harness, credentialId)
    ? MIRRORED.delivery
    : HARNESS_INFO[harness].capabilities.delivery;

export const recogniseKey = (key: string): HarnessId | null =>
  HARNESS_IDS.find((id) =>
    HARNESS_INFO[id].key?.prefixes.some((prefix) => key.startsWith(prefix))
  ) ?? null;
