import {
  ChatTeardropIcon,
  ClockIcon,
  type Icon,
  ListChecksIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { CARD, CARD_ROW } from "@/components/triggers/trigger-card";

const EXAMPLES: readonly {
  readonly icon: Icon;
  readonly kind: string;
  readonly text: string;
}[] = [
  {
    icon: ChatTeardropIcon,
    kind: "Message",
    text: "When a bug is reported in #support, draft a fix in the thread",
  },
  {
    icon: ClockIcon,
    kind: "Schedule",
    text: "Every Friday at 4 PM, post a changelog from #eng",
  },
  {
    icon: ChatTeardropIcon,
    kind: "Message",
    text: "When a customer asks for a feature, add it to Roadmap",
  },
  {
    icon: UserIcon,
    kind: "Message",
    text: "When someone asks me for a review, draft it in the thread",
  },
  {
    icon: ListChecksIcon,
    kind: "Message",
    text: "Whenever a message relates to a todo item, update its status to reflect this",
  },
  {
    icon: ClockIcon,
    kind: "Schedule",
    text: "On weekdays at 9 AM, add what I missed to My day",
  },
];

export function DescribeExamples({
  onPick,
}: {
  readonly onPick: (text: string) => void;
}) {
  return (
    <section className="flex flex-col gap-2.5 pt-7">
      <h3 className="px-0.5 text-ink-body text-xs leading-4">
        Start from an example
      </h3>
      <ul className={CARD} data-design="describe-examples">
        {EXAMPLES.map(({ icon: Glyph, kind, text }) => (
          <li className={CARD_ROW} key={text}>
            <button
              className="flex h-12 w-full items-center gap-2.5 px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
              onClick={() => onPick(text)}
              type="button"
            >
              <Glyph className="size-3.5 shrink-0 text-ink-faint" />
              <span className="min-w-0 flex-1 truncate text-ink-body text-label leading-4">
                {text}
              </span>
              <span className="shrink-0 text-ink-secondary text-xs leading-4">
                {kind}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
