import { EmojiName } from "@avazal/schema/slack/ids";
import {
  Popover,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Option, Schema } from "effect";
import { useState } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import {
  EmojiPicker,
  pickerIntent,
} from "@/components/chat/emoji/emoji-picker";
import { EmojiPickerContent } from "@/components/chat/emoji/emoji-picker-content";
import { ChipPill } from "@/components/pills/chip-pill";
import type { EmojiOwners } from "@/components/settings/slack/reaction-rows";

const emojiNameOf = Schema.decodeUnknownOption(EmojiName);

export function EmojiChoice({
  label,
  onChange,
  taken,
  value,
}: {
  readonly label: string;
  readonly onChange: (name: EmojiName) => void;
  readonly taken: EmojiOwners;
  readonly value: string;
}) {
  const [open, setOpen] = useState(false);
  const [clash, setClash] = useState<string | null>(null);
  const owner = clash === null ? undefined : taken.get(clash);
  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        setClash(null);
      }}
      open={open}
    >
      <PopoverTrigger
        {...pickerIntent}
        render={
          <ChipPill
            aria-label={`${label} emoji`}
            chevron
            className="pl-1.5"
            render={<button type="button" />}
          />
        }
      >
        <span className="text-sm leading-none">
          <EmojiGlyph name={value} />
        </span>
      </PopoverTrigger>
      <EmojiPickerContent align="start">
        {owner === undefined ? null : (
          <p
            className="truncate px-3.5 pt-2.5 text-ink-faint text-xs leading-4"
            role="alert"
          >
            :{clash}: is already {owner}
          </p>
        )}
        <EmojiPicker
          onPick={(name) => {
            const picked = emojiNameOf(name);
            if (Option.isNone(picked)) {
              return;
            }
            if (taken.has(name)) {
              setClash(name);
              return;
            }
            onChange(picked.value);
            setOpen(false);
          }}
        />
      </EmojiPickerContent>
    </Popover>
  );
}
