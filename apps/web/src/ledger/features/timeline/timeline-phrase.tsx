import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import type {
  PhraseSegment,
  PhraseTone,
} from "@/ledger/features/timeline/phrase-segment";

type PhraseSize = "sm" | "label";

const TONE: Readonly<Record<PhraseSize, Record<PhraseTone, string>>> = {
  sm: {
    muted: "text-ink-muted text-sm/5",
    ink: "text-ink text-sm/5",
    mono: "font-mono text-ink text-label/5",
  },
  label: {
    muted: "text-ink-muted text-label/4.5",
    ink: "text-ink text-label/4.5",
    mono: "font-mono text-ink text-xs/4",
  },
};

export function TimelinePhrase({
  segments,
  size = "sm",
}: {
  readonly segments: readonly PhraseSegment[];
  readonly size?: PhraseSize;
}) {
  return segments.map((segment, index) => (
    <Fragment key={`${index}:${segment.text}`}>
      {" "}
      <span
        className={cn(
          TONE[size][segment.tone],
          segment.state && "inline-flex items-center gap-1 align-top"
        )}
      >
        {segment.state ? <StateIcon state={segment.state} /> : null}
        {segment.text}
      </span>
    </Fragment>
  ));
}
