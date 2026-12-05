import type {
  PhraseSegment,
  PhraseTone,
} from "@/ledger/features/chains/chain-event-phrase";

const TONE: Readonly<Record<PhraseTone, string>> = {
  muted: "text-ink-muted text-sm/5",
  ink: "text-ink text-sm/5",
  mono: "font-mono text-ink text-label/5",
};

export function ChainPhrase({
  segments,
}: {
  readonly segments: readonly PhraseSegment[];
}) {
  return segments.map((segment) => (
    <div className={TONE[segment.tone]} key={segment.text}>
      {segment.text}
    </div>
  ));
}
