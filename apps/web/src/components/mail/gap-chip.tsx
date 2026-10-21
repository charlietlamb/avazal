import type { Gap } from "@avazal/schema/mail-ai";
import { gapAttributes } from "@/mail/draft-dom";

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
        className="field-sizing-content h-[22px] min-w-[3ch] max-w-full bg-transparent p-0 align-baseline not-placeholder-shown:text-ink-body text-[14px] text-brand-text leading-[22px] underline not-placeholder-shown:no-underline decoration-brand-text/50 decoration-dashed underline-offset-4 caret-caret outline-none placeholder:text-brand-text"
        placeholder={gap.label}
        spellCheck
        title={gap.question}
        type="text"
      />
    </span>
  );
}
