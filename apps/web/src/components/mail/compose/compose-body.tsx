import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { cn } from "@avazal/ui/lib/utils";
import type { RefObject } from "react";
import {
  caretText,
  plainObjectText,
  useObjectPicker,
} from "@/objects/object-picker";

const BODY_TEXT =
  "border-0 p-3.5 text-ink-body text-sm leading-5.5 caret-caret";

export function ComposeBody({
  bodyRef,
  onChange,
  value,
}: {
  readonly bodyRef: RefObject<HTMLTextAreaElement | null>;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  const picker = useObjectPicker({
    container: () => bodyRef.current,
    onPick: (picked) => {
      const textarea = bodyRef.current;
      if (textarea === null) {
        return;
      }
      textarea.setRangeText(
        `${plainObjectText(picked)} `,
        picked.match.start,
        textarea.selectionStart,
        "end"
      );
      onChange(textarea.value);
    },
  });
  return (
    <>
      <Textarea
        aria-label="Message"
        className={cn(
          BODY_TEXT,
          "min-h-40 flex-1 px-3.5 pt-3 pb-2 leading-5.25"
        )}
        data-primary-input=""
        onChange={(event) => {
          onChange(event.target.value);
          picker.track(caretText(event.target));
        }}
        onKeyDown={picker.onKeyDown}
        onSelect={(event) => picker.track(caretText(event.currentTarget))}
        placeholder="Write a message"
        ref={bodyRef}
        value={value}
        variant="composer"
      />
      {picker.menu(bodyRef)}
    </>
  );
}
