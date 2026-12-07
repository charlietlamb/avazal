import { DEPLOY_SUFFIX, EDIT_INFIX } from "../../../store/erasure";
import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord } from "../events/stored-slack";
import { isAgentMessage, messageKey } from "./message-mapping";
import { compact } from "./provenance";
import { attachmentsOf, linksOf } from "./text-signals";

type DeployState = "started" | "succeeded" | "failed";

const ELSEWHERE =
  /(?<![a-z])(?:staging|stage|preview|sandbox|qa|canary|dev|development|test)(?![a-z])/i;
const DEPLOYING = String.raw`(?:deploy|swap|promot|releas|roll(?:ed|ing)?[ -]?out|ship)[a-z]*|:rocket:|\u{1F680}`;
const TOWARD = String.raw`(?:(?<![a-z])(?:to|into|on)\s+|2)[*_\x60]*prod(?:uction)?(?![a-z-])`;
const PRODUCTION_DEPLOY = new RegExp(
  String.raw`(?<![a-z])(?:${DEPLOYING})[^\n]{0,160}?${TOWARD}|(?<![a-z])prod(?:uction)?\s+(?:deploy|swap)`,
  "iu"
);
const QUESTION = /\?\s*$/m;
const FAILED =
  /(?<![a-z])(?:failed|failure|rolled back|reverted|aborted)(?![a-z])|:x:|:rotating_light:|\u{274C}/iu;
const SUCCEEDED =
  /(?<![a-z])(?:succeeded|success(?:ful)?|completed?|done|finished|deployed|swapped|promoted|released|shipped|(?:is|now|went) live)(?![a-z])|:white_check_mark:|:heavy_check_mark:|\u{2705}/iu;
const GITHUB =
  /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull\/(\d+)|commit\/([0-9a-f]{40}))(?:[/?#]|$)/;
const SHA = /`([0-9a-f]{7,40})`|\/commit\/([0-9a-f]{7,40})/;

const TITLES: Readonly<Record<DeployState, string>> = {
  started: "Deploying to production",
  succeeded: "Deployed to production",
  failed: "Production deploy failed",
};

const deploySubject = (channel: string, root: string) =>
  `slack-deploy:${channel}:${root}`;

const textOf = (message: MessageCore) =>
  [
    message.text,
    ...attachmentsOf(message.attachments ?? []).map(({ text }) => text),
  ]
    .filter(Boolean)
    .join("\n");

const isProductionDeploy = (text: string) =>
  PRODUCTION_DEPLOY.test(text) && !ELSEWHERE.test(text) && !QUESTION.test(text);

const stateOf = (text: string): DeployState => {
  if (FAILED.test(text)) {
    return "failed";
  }
  return SUCCEEDED.test(text) ? "succeeded" : "started";
};

const shippedOf = (text: string) =>
  linksOf(text).flatMap((link) => {
    const [, repo, pull, sha] = GITHUB.exec(link) ?? [];
    if (repo === undefined) {
      return [];
    }
    return [
      {
        repo,
        to: pull
          ? `github:${repo}/pull/${pull}`
          : `github:${repo}/commit/${sha}`,
      },
    ];
  });

const factOf = (message: MessageCore | undefined) => {
  if (message === undefined || !isAgentMessage(message)) {
    return;
  }
  const text = textOf(message);
  if (!isProductionDeploy(text)) {
    return;
  }
  const sha = SHA.exec(text);
  return {
    state: stateOf(text),
    shipped: shippedOf(text),
    sha: sha?.[1] ?? sha?.[2],
  };
};

const sameFact = (
  fact: NonNullable<ReturnType<typeof factOf>>,
  previous: MessageCore | undefined
) => JSON.stringify(fact) === JSON.stringify(factOf(previous));

interface Mapped {
  readonly event: {
    readonly data: Readonly<Record<string, unknown>> & {
      readonly provenance: Readonly<Record<string, string>>;
    };
  };
}

export const deployOf = <M extends Mapped>(
  channel: ChannelRecord,
  message: MessageCore,
  mapped: M,
  previous?: MessageCore
) => {
  const fact = factOf(message);
  if (fact === undefined || (previous && sameFact(fact, previous))) {
    return [];
  }
  const { state, shipped, sha } = fact;
  const { editedTs } = mapped.event.data;
  const stamp = typeof editedTs === "string" ? `${EDIT_INFIX}${editedTs}` : "";
  const fields = compact({
    state,
    environment: "production",
    repo: shipped[0]?.repo,
    sha,
  });
  return [
    {
      ...mapped,
      refTier: "asserted" as const,
      slot: `deploy:${message.ts}${stamp}`,
      eventKey: `${messageKey(channel.id, message.ts)}${stamp}${DEPLOY_SUFFIX}`,
      event: {
        ...mapped.event,
        type: `slack.deployment.${state}`,
        subject: deploySubject(channel.id, message.thread_ts ?? message.ts),
        title: TITLES[state],
        refs: [...new Set(shipped.map(({ to }) => to))].map((to) => ({
          to,
          rel: "ships",
        })),
        data: {
          ...mapped.event.data,
          ...fields,
          provenance: {
            ...mapped.event.data.provenance,
            ...Object.fromEntries(
              Object.keys(fields).map((key) => [`data.${key}`, "agent"])
            ),
          },
        },
      },
    },
  ];
};
