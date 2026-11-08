import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import { EmojiSkinTone } from "@/components/chat/emoji/emoji-skin-tone";

export function EmojiPickerFooter({
  onAdd,
  onTone,
  preview,
  tone,
}: {
  readonly onAdd: (() => void) | null;
  readonly onTone: (tone: number | undefined) => void;
  readonly preview: string | null;
  readonly tone: number | undefined;
}) {
  return (
    <div className="relative flex h-15 shrink-0 items-center gap-3 border-border-subtle border-t bg-alpha-2 px-3.5">
      {preview === null ? (
        onAdd && (
          <button
            className="h-7 rounded-tile border border-border px-3 font-bold text-[13px] hover:bg-alpha-4"
            onClick={onAdd}
            type="button"
          >
            Add emoji
          </button>
        )
      ) : (
        <>
          <span className="flex size-8 shrink-0 items-center justify-center text-[32px] leading-none [&_img]:size-8">
            <EmojiGlyph name={preview} skinTone={tone} />
          </span>
          <span className="flex min-w-0 flex-col text-ink-secondary">
            <span className="truncate font-bold text-[14px] leading-[18px]">
              {preview.replaceAll("_", " ")}
            </span>
            <span className="truncate text-[13px] leading-4">{`:${preview}:`}</span>
          </span>
        </>
      )}
      <EmojiSkinTone onTone={onTone} tone={tone} />
    </div>
  );
}
