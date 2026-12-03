import { ANY } from "@avazal/schema/ambient/triggers/selection";
import type {
  SourceTag,
  TriggerSource,
} from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId } from "@avazal/schema/chat/ids";
import type { Conversation } from "@avazal/schema/chat/chat";
import { PromptText } from "@/components/prompt/prompt-text";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { CARD, CARD_ROW } from "@/components/triggers/trigger-card";
import type { PromptValue } from "@/prompt/prompt-dom";
import { linkedPrompt } from "@/prompt/prompt-link";
import {
  NEW_SOURCE,
  type WhenValues,
  withPicks,
} from "@/triggers/when-values";

const KIND: Readonly<Record<SourceTag, string>> = {
  Message: "Slack",
  Github: "GitHub",
  Schedule: "Schedule",
};

type Channels = readonly Pick<Conversation, "id" | "name">[];

const idsOf = (names: readonly string[], channels: Channels) =>
  channels.flatMap(({ id, name }) =>
    name !== null && names.includes(name) ? [toConversationId(id)] : []
  );

const inChannels = (names: readonly string[], channels: Channels) =>
  withPicks(NEW_SOURCE.Message, "where", idsOf(names, channels));

interface Example {
  readonly source: (channels: Channels) => TriggerSource;
  readonly fitsPrompt: boolean;
  readonly text: string;
}

const EXAMPLES: readonly Example[] = [
  {
    source: (channels) => inChannels(["shipped"], channels),
    fitsPrompt: false,
    text: "Message me a summary of everything new in #shipped",
  },
  {
    source: () => ({
      ...NEW_SOURCE.Github,
      pullRequests: { _tag: "Only", values: ["merged"] },
      repositories: ANY,
    }),
    fitsPrompt: false,
    text: "Post a two-line changelog entry to #shipped",
  },
  {
    source: (channels) => ({
      ...NEW_SOURCE.Schedule,
      at: "17:00",
      reads: idsOf(["shipped", "eng"], channels),
    }),
    fitsPrompt: false,
    text: "Every weekday at 5 PM, message me what went out in #shipped and #eng",
  },
  {
    source: (channels) => inChannels(["support"], channels),
    fitsPrompt: true,
    text: "When a customer reports a bug, draft a fix and reply in the thread",
  },
  {
    source: (channels) => inChannels(["incidents"], channels),
    fitsPrompt: false,
    text: "Post a two-line summary to #leadership",
  },
];

export function ComposeExamples({
  channels,
  onPick,
}: {
  readonly channels: Channels;
  readonly onPick: (value: PromptValue, when: WhenValues) => void;
}) {
  return (
    <section className="flex flex-col gap-2.5 pt-7">
      <h3 className="px-0.5 text-ink-body text-xs leading-4">
        Start from an example
      </h3>
      <ul className={CARD} data-design="compose-examples">
        {EXAMPLES.map((example) => {
          const value = linkedPrompt(example.text, channels);
          const source = example.source(channels);
          return (
            <li className={CARD_ROW} key={example.text}>
              <button
                className="flex h-12 w-full items-center gap-2.5 px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
                onClick={() =>
                  onPick(value, {
                    sources: [source],
                    fitsPrompt: example.fitsPrompt,
                  })
                }
                type="button"
              >
                <SourceMark size={14} tag={source._tag} />
                <PromptText
                  className="flex-1 truncate text-ink-body text-label leading-5"
                  value={value}
                />
                <span className="shrink-0 text-ink-secondary text-xs leading-4">
                  {KIND[source._tag]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
