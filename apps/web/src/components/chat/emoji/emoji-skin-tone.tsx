import { useState } from "react";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import { EMOJI_TONES } from "@/components/chat/emoji/use-emoji-picker";

export function EmojiSkinTone({
  onTone,
  tone,
}: {
  readonly onTone: (tone: number | undefined) => void;
  readonly tone: number | undefined;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <button
        aria-expanded={choosing}
        aria-label="Choose skin tone"
        className="ml-auto flex h-7 shrink-0 items-center rounded-lg px-[3px] font-bold text-[14px] text-ink-secondary leading-4 hover:bg-alpha-4 [&_img]:size-[22px]"
        onClick={() => setChoosing(!choosing)}
        type="button"
      >
        <span className="text-[19px]">
          <EmojiGlyph name="raised_hand" skinTone={tone} />
        </span>
        <span className="mx-[3px]">Skin tone</span>
      </button>
      {choosing ? (
        <fieldset
          aria-label="Skin tone"
          className="absolute right-[19px] bottom-11 flex rounded-lg border border-border-subtle bg-menu p-1"
        >
          {EMOJI_TONES.map((candidate) => (
            <button
              aria-label={candidate.label}
              aria-pressed={tone === candidate.tone}
              className="flex h-8 w-[37px] items-center justify-center rounded-sm text-[22px] leading-none outline-none hover:bg-alpha-8 focus-visible:bg-alpha-8 aria-pressed:bg-alpha-8 [&_img]:size-[22px]"
              key={candidate.label}
              onClick={() => {
                onTone(candidate.tone);
                setChoosing(false);
              }}
              type="button"
            >
              <EmojiGlyph name="raised_hand" skinTone={candidate.tone} />
            </button>
          ))}
        </fieldset>
      ) : null}
    </>
  );
}
