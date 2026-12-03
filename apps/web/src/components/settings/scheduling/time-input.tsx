import { Input } from "@avazal/ui/components/inputs/input";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { useState } from "react";
import {
  minutesToClock,
  parseClock,
} from "@/settings/scheduling/scheduling-form";

const COMPLETE_LENGTH = 4;

export function TimeInput({
  describedBy,
  invalid,
  label,
  minutes,
  onCommit,
}: {
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly label: string;
  readonly minutes: number;
  readonly onCommit: (minutes: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    const parsed = parseClock(text);
    if (parsed !== null && parsed !== minutes) {
      onCommit(parsed);
    }
  };
  return (
    <Input
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-label={label}
      autoComplete="off"
      className="h-7.5 w-22 shrink-0 rounded-control px-2 text-center text-ink text-label tabular-nums"
      inputMode="numeric"
      onBlur={(event) => {
        commit(event.target.value);
        setDraft(null);
      }}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (text.trim().length >= COMPLETE_LENGTH) {
          commit(text);
        }
      }}
      onFocus={(event) => {
        setDraft(minutesToClock(minutes));
        event.target.select();
      }}
      spellCheck={false}
      value={draft ?? wallClock(minutesToClock(minutes))}
    />
  );
}
