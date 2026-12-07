import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord } from "../events/stored-slack";
import { isAgentMessage, messageKey } from "./message-mapping";
import { compact } from "./provenance";
import { attachmentsOf, linksOf } from "./text-signals";

type DeployState = "started" | "succeeded" | "failed";

const PRODUCTION = /(?<![a-z-])prod(?:uction)?(?![a-z-])/i;
const ELSEWHERE =
  /(?<![a-z])(?:staging|stage|preview|sandbox|qa|canary|dev|development|test)(?![a-z])/i;
const PROMOTED = /(?:to|into|2|→|->)\s*[*_`]*prod/i;
const DEPLOYING =
  /(?<![a-z])(?:deploy|swap|promot|releas|roll(?:ed|ing)?[ -]?out|ship)|:rocket:|\u{1F680}/iu;
const FAILED =
  /(?<![a-z])(?:fail|error|rolled back|rollback|revert|abort)|:x:|:rotating_light:|\u{274C}/iu;
const SUCCEEDED =
  /(?<![a-z])(?:succe|complete|done(?![a-z])|finished|deployed|swapped|promoted|released|shipped|(?:is|now|went) live)|:white_check_mark:|:heavy_check_mark:|\u{2705}/iu;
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
  PRODUCTION.test(text) &&
  DEPLOYING.test(text) &&
  (!ELSEWHERE.test(text) || PROMOTED.test(text));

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
  mapped: M
) => {
  const { editedTs } = mapped.event.data;
  const text = textOf(message);
  if (!(isAgentMessage(message) && isProductionDeploy(text))) {
    return [];
  }
  const state = stateOf(text);
  const shipped = shippedOf(text);
  const sha = SHA.exec(text);
  const stamp = typeof editedTs === "string" ? `:edit:${editedTs}` : "";
  const fields = compact({
    state,
    environment: "production",
    repo: shipped[0]?.repo,
    sha: sha?.[1] ?? sha?.[2],
  });
  return [
    {
      ...mapped,
      refTier: "asserted" as const,
      slot: `deploy:${message.ts}${stamp}`,
      eventKey: `${messageKey(channel.id, message.ts)}${stamp}:deploy`,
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
