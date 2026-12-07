import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import {
  CHANNEL_NAME_MAX,
  channelNameDraft,
} from "@/chat/channels/channel-admin";
import {
  FIELD_COUNT,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_INVALID,
} from "@/components/chat/field-styles";

export function ChannelNameField({
  error,
  id,
  onChange,
  value,
}: {
  readonly error: string | null;
  readonly id: string;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          FIELD_SURFACE,
          "flex h-8 shrink-0 items-center gap-1.5 px-2.5",
          error !== null && FIELD_INVALID
        )}
      >
        <span className="text-ink-subtle text-label leading-4">#</span>
        <input
          aria-describedby={`${id}-hint`}
          aria-invalid={error !== null}
          autoComplete="off"
          autoFocus
          className={FIELD_INPUT}
          id={id}
          onChange={(event) => onChange(channelNameDraft(event.target.value))}
          placeholder="e.g. q4-launch"
          spellCheck={false}
          value={value}
        />
        <span className={FIELD_COUNT}>{CHANNEL_NAME_MAX - value.length}</span>
      </div>
      <p
        className={cn(FIELD_HINT, error !== null && "text-destructive")}
        id={`${id}-hint`}
      >
        {error ?? "Lowercase, no spaces or periods."}
      </p>
    </div>
  );
}
