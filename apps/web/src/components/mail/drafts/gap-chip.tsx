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
        className="field-sizing-content h-5.5 min-w-[3ch] max-w-full border-ink border-b border-dashed bg-transparent p-0 align-baseline font-medium text-ink text-sm leading-5.5 caret-caret outline-none placeholder:font-medium placeholder:text-ink focus:border-transparent focus:shadow-underline"
        placeholder={gap.label}
        spellCheck
        title={gap.question}
        type="text"
      />
    </span>
  );
}
