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
        className="field-sizing-content -my-px h-[22px] min-w-[3ch] max-w-full rounded-[5px] bg-brand-text/8 not-placeholder-shown:bg-alpha-4 px-1.5 font-medium not-placeholder-shown:font-normal not-placeholder-shown:text-ink text-[14px] text-brand-text leading-[22px] outline-none transition-[background-color,box-shadow] duration-150 ease-out placeholder:font-medium placeholder:text-brand-text/75 focus:bg-brand-text/12 focus:shadow-[0_0_0_2px_color-mix(in_oklch,var(--brand-text)_35%,transparent)]"
        placeholder={gap.label}
        spellCheck
        title={gap.question}
        type="text"
      />
    </span>
  );
}
