import type { Gap } from "@avazal/schema/mail/ai";
import { gapAttributes } from "@/mail/drafts/draft-dom";

export function GapChip({ gap }: { readonly gap: Gap }) {
  return (
    <span
      className="inline-block align-baseline"
      contentEditable={false}
      {...gapAttributes(gap.id)}
    >
      <input
        aria-description={gap.question}
        aria-label={gap.label}
        autoComplete="off"
        className="field-sizing-content h-5.5 min-w-[3ch] max-w-full bg-transparent p-0 align-baseline font-medium text-ink text-sm leading-5.5 underline decoration-1 decoration-dashed underline-offset-4 caret-caret outline-none [text-underline-position:from-font] placeholder:font-medium placeholder:text-ink placeholder:underline placeholder:decoration-1 placeholder:decoration-dashed placeholder:underline-offset-4 placeholder:[text-underline-position:from-font]"
        placeholder={gap.label}
        spellCheck
        title={gap.question}
        type="text"
      />
    </span>
  );
}
