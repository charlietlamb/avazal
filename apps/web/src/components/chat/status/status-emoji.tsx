import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useState } from "react";
import {
  EmojiPicker,
  pickerIntent,
} from "@/components/chat/emoji/emoji-picker";

export function StatusEmoji({
  onChange,
  value,
}: {
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        {...pickerIntent}
        aria-label="Choose status emoji"
        className="flex size-6 shrink-0 items-center justify-center rounded-item bg-chip text-label"
        type="button"
      >
        {shortcodeText(value)}
      </PopoverTrigger>
      <PopoverContent align="start" className="p-0">
        <EmojiPicker
          onPick={(name) => {
            onChange(`:${name}:`);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
