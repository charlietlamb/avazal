import { cn } from "@avazal/ui/lib/utils";
import type { RefObject } from "react";
import {
  caretText,
  plainObjectText,
  useObjectPicker,
} from "@/objects/object-picker";

export const BODY_TEXT =
  "field-sizing-content w-full resize-none border-0 bg-transparent p-3.5 text-ink-body text-sm leading-5.5 caret-caret outline-none placeholder:text-ink-subtle";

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
      <textarea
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
      />
      {picker.menu(bodyRef)}
    </>
  );
}
