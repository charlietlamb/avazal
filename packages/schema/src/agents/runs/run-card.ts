import type {
  Inline,
  RichText,
  RichTextBlock,
} from "../../chat/messages/rich-text";
import { HARNESS_INFO } from "./catalog";
import {
  describeSteps,
  elapsed,
  isBusy,
  latestPart,
  oneLine,
  openQuestion,
  recentSteps,
  STATE_LABEL,
  stepText,
  transcriptSteps,
} from "./describe";
import { isFinal } from "./events";
import type { HarnessId, Target } from "./harness";
import type { Step, Transcript } from "./transcript";

const RESULT_LENGTH = 280;

const OUTCOME_MARK: Readonly<Record<Step["outcome"], string>> = {
  running: "•",
  ok: "✓",
  failed: "✗",
};

export interface RunCardInput {
  readonly by: string;
  readonly externalUrl: string | null;
  readonly harness: HarnessId;
  readonly runUrl: string;
  readonly target: Target | null;
  readonly title: string;
  readonly transcript: Transcript;
}

const section = (...inlines: readonly Inline[]): RichTextBlock => ({
  _tag: "Section",
  inlines,
});

const statusLine = ({ transcript, target }: RunCardInput) => {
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

const stepLine = (step: Step) =>
  `${OUTCOME_MARK[step.outcome]} ${stepText(step)}`;

const quote = (text: string): RichTextBlock => ({
  _tag: "Quote",
  inlines: [{ _tag: "Text", text }],
});

const progressBlock = (
  transcript: Transcript,
  detailed: boolean
): readonly RichTextBlock[] => {
  const steps = transcriptSteps(transcript);
  if (steps.length === 0) {
    return [];
  }
  if (!(detailed && isBusy(transcript.state))) {
    const summary = describeSteps(steps);
    return summary === ""
      ? []
      : [
          section({
            _tag: "Text",
            text: `${summary[0]?.toUpperCase() ?? ""}${summary.slice(1)}`,
          }),
        ];
  }
  return [
    {
      _tag: "List",
      style: "bullet",
      indent: 0,
      items: recentSteps(transcript).map((step) => [
        { _tag: "Text", text: stepLine(step) },
      ]),
    },
  ];
};

const questionBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const question = openQuestion(transcript);
  return question === undefined ? [] : [quote(question.text)];
};

const resultBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const text = latestPart(transcript, "Text");
  return isBusy(transcript.state) ||
    openQuestion(transcript) !== undefined ||
    text === undefined
    ? []
    : [quote(oneLine(text.text, RESULT_LENGTH))];
};

const pullRequestBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const pullRequest = latestPart(transcript, "PullRequest");
  return pullRequest === undefined
    ? []
    : [
        section(
          { _tag: "Text", text: "Pull request: " },
          {
            _tag: "Link",
            url: pullRequest.url,
            text: pullRequest.title ?? `#${pullRequest.number ?? ""}`,
          }
        ),
      ];
};

const linksBlock = (input: RunCardInput): RichTextBlock =>
  section(
    { _tag: "Link", url: input.runUrl, text: "Open in Avazal" },
    ...(input.externalUrl === null
      ? []
      : [
          { _tag: "Text" as const, text: "  ·  " },
          {
            _tag: "Link" as const,
            url: input.externalUrl,
            text: `Open in ${HARNESS_INFO[input.harness].name}`,
          },
        ])
  );

const contentBlocks = (transcript: Transcript) => [
  ...questionBlock(transcript),
  ...resultBlock(transcript),
  ...pullRequestBlock(transcript),
];

export const runCard = (input: RunCardInput): RichText => {
  const detailed = !HARNESS_INFO[input.harness].privateThreads;
  return {
    blocks: [
      section({ _tag: "Text", text: input.title, style: { bold: true } }),
      section({ _tag: "Text", text: statusLine(input) }),
      ...progressBlock(input.transcript, detailed),
      ...(detailed ? contentBlocks(input.transcript) : []),
      linksBlock(input),
      section({
        _tag: "Text",
        text: `Started by ${input.by} from Avazal`,
        style: { italic: true },
      }),
    ],
  };
};
