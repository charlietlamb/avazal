import type { Inline, RichText } from "../../chat/messages/rich-text";
import { HARNESS_INFO } from "./catalog";
import { elapsed, latestPart, STATE_LABEL } from "./describe";
import { isFinal } from "./events";
import type { HarnessId, Target } from "./harness";
import type { Transcript } from "./transcript";

const SEPARATOR: Inline = { _tag: "Text", text: " · " };

export interface RunCardInput {
  readonly harness: HarnessId;
  readonly runUrl: string;
  readonly target: Target | null;
  readonly transcript: Transcript;
}

const status = ({ transcript, target }: RunCardInput) => {
  const took =
    isFinal(transcript.state) &&
    transcript.startedAt !== null &&
    transcript.updatedAt !== null
      ? elapsed(transcript.startedAt, transcript.updatedAt)
      : null;
  return [STATE_LABEL[transcript.state], took, target?.label ?? null]
    .filter((part) => part !== null)
    .join(" · ");
};

const pullRequestLink = ({
  harness,
  transcript,
}: RunCardInput): readonly Inline[] => {
  const pullRequest = HARNESS_INFO[harness].privateThreads
    ? undefined
    : latestPart(transcript, "PullRequest");
  return pullRequest === undefined
    ? []
    : [
        SEPARATOR,
        {
          _tag: "Link",
          url: pullRequest.url,
          text:
            pullRequest.number === null
              ? "Pull request"
              : `PR #${pullRequest.number}`,
        },
      ];
};

export const runCard = (input: RunCardInput): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        {
          _tag: "Text",
          text: HARNESS_INFO[input.harness].name,
          style: { bold: true },
        },
        { _tag: "Text", text: ` · ${status(input)} · ` },
        { _tag: "Link", url: input.runUrl, text: "Open in Avazal" },
        ...pullRequestLink(input),
      ],
    },
  ],
});
