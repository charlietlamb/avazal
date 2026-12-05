import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import {
  CHANNEL_NAME_MAX,
  channelNameDraft,
} from "@/chat/channels/channel-admin";
import {
  FIELD,
  FIELD_COUNT,
  FIELD_HINT,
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
          FIELD,
          "flex h-8 shrink-0 items-center gap-1.5 px-2.5",
          error !== null && FIELD_INVALID
        )}
      >
        <span className="text-ink-subtle text-label leading-4">#</span>
        <Input
          aria-describedby={`${id}-hint`}
          aria-invalid={error !== null}
          autoComplete="off"
          autoFocus
          className="leading-4"
          id={id}
          onChange={(event) => onChange(channelNameDraft(event.target.value))}
          placeholder="e.g. q4-launch"
          spellCheck={false}
          value={value}
          variant="inline"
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
