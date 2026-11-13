import type {
  Inline,
  RichText,
  RichTextBlock,
} from "../../chat/messages/rich-text";
import { HARNESS_INFO } from "./catalog";
import { describeSteps, elapsed, STATE_LABEL, STEP_VERB } from "./describe";
import { isFinal } from "./events";
import type { HarnessId, Target } from "./harness";
import type { Step, Transcript, TranscriptPart } from "./transcript";

const STEPS_SHOWN = 3;
const STEP_LENGTH = 60;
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

const latest = <T extends TranscriptPart["_tag"]>(
  transcript: Transcript,
  tag: T
) =>
  transcript.parts.findLast(
    (part): part is Extract<TranscriptPart, { _tag: T }> => part._tag === tag
  );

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

const isActive = (transcript: Transcript) =>
  transcript.state === "queued" || transcript.state === "working";

const oneLine = (text: string, max: number) => {
  const line = text.trim().split("\n")[0] ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const stepLine = (step: Step) =>
  [
    OUTCOME_MARK[step.outcome],
    STEP_VERB[step.kind],
    oneLine(step.title, STEP_LENGTH),
  ]
    .filter((part) => part !== "")
    .join(" ");

const quote = (text: string): RichTextBlock => ({
  _tag: "Quote",
  inlines: [{ _tag: "Text", text }],
});

const openQuestion = (transcript: Transcript) => {
  const question = latest(transcript, "Question");
  return question?.answer === null ? question : undefined;
};

const progressBlock = (
  transcript: Transcript,
  detailed: boolean
): readonly RichTextBlock[] => {
  const steps = transcript.parts.flatMap((part) =>
    part._tag === "Steps" ? part.steps : []
  );
  if (steps.length === 0) {
    return [];
  }
  if (!(detailed && isActive(transcript))) {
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
      items: steps
        .slice(-STEPS_SHOWN)
        .map((step) => [{ _tag: "Text", text: stepLine(step) }]),
    },
  ];
};

const questionBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const question = openQuestion(transcript);
  return question === undefined ? [] : [quote(question.text)];
};

const resultBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const text = latest(transcript, "Text");
  return isActive(transcript) ||
    openQuestion(transcript) !== undefined ||
    text === undefined
    ? []
    : [quote(oneLine(text.text, RESULT_LENGTH))];
};

const pullRequestBlock = (transcript: Transcript): readonly RichTextBlock[] => {
  const pullRequest = latest(transcript, "PullRequest");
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
