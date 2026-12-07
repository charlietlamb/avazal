import type { EventView } from "@/ledger/api/contract/event";
import type { WorkState } from "@/ledger/components/state-icon/work-state";

export type PhraseTone = "muted" | "ink" | "mono";

export interface PhraseSegment {
  readonly state?: WorkState;
  readonly text: string;
  readonly tone: PhraseTone;
}

export type Phrase = (
  event: EventView,
  events: readonly EventView[]
) => PhraseSegment[];

export const muted = (text: string): PhraseSegment => ({ text, tone: "muted" });

export const ink = (text: unknown): PhraseSegment => ({
  text: String(text ?? ""),
  tone: "ink",
});

export const mono = (text: unknown): PhraseSegment => ({
  text: String(text ?? ""),
  tone: "mono",
});

export const prefixed = (prefix: string, value: unknown) =>
  value === undefined ? undefined : `${prefix}${value}`;

export const onto = (word: string, value: unknown, tone = mono) =>
  value === undefined ? [] : [muted(word), tone(value)];
