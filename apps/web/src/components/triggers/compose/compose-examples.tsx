import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatTeardropIcon,
  ClockIcon,
  type Icon,
  ListChecksIcon,
} from "@phosphor-icons/react";
import { PromptText } from "@/components/prompt/prompt-text";
import { CARD, CARD_ROW } from "@/components/triggers/trigger-card";
import type { PromptValue } from "@/prompt/prompt-dom";
import { linkedPrompt } from "@/prompt/prompt-link";

const EXAMPLES: readonly {
  readonly icon: Icon;
  readonly kind: string;
  readonly text: string;
}[] = [
  {
    icon: ChatTeardropIcon,
    kind: "Message",
    text: "Message me a summary of everything new in #shipped",
  },
  {
    icon: ClockIcon,
    kind: "Schedule",
    text: "Every weekday at 5 PM, message me what went out in #shipped and #eng",
  },
  {
    icon: ChatTeardropIcon,
    kind: "Message",
    text: "When a customer in #support reports a bug, have Claude Code draft a fix and reply in the thread",
  },
  {
    icon: ListChecksIcon,
    kind: "Message",
    text: "Whenever a message relates to something in Roadmap, update its status to match",
  },
  {
    icon: ChatTeardropIcon,
    kind: "Message",
    text: "When anyone posts in #incidents, post a two-line summary to #leadership",
  },
];

export function ComposeExamples({
  channels,
  onPick,
}: {
  readonly channels: readonly Pick<Conversation, "id" | "name">[];
  readonly onPick: (value: PromptValue) => void;
}) {
  return (
    <section className="flex flex-col gap-2.5 pt-7">
      <h3 className="px-0.5 text-ink-body text-xs leading-4">
        Start from an example
      </h3>
      <ul className={CARD} data-design="compose-examples">
        {EXAMPLES.map(({ icon: Glyph, kind, text }) => {
          const value = linkedPrompt(text, channels);
          return (
            <li className={CARD_ROW} key={text}>
              <button
                className="flex h-12 w-full items-center gap-2.5 px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
                onClick={() => onPick(value)}
                type="button"
              >
                <Glyph className="size-3.5 shrink-0 text-ink-faint" />
                <PromptText
                  className="flex-1 truncate text-ink-body text-label leading-5"
                  value={value}
                />
                <span className="shrink-0 text-ink-secondary text-xs leading-4">
                  {kind}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
