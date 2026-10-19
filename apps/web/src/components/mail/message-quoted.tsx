import { useState } from "react";

export function MessageQuoted({ quoted }: { readonly quoted: string }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <button
        aria-expanded={shown}
        className="w-fit cursor-pointer text-left text-[13px] text-ink-faint leading-4 hover:text-ink-muted"
        onClick={() => setShown((current) => !current)}
        type="button"
      >
        {shown ? "••• Hide quoted text" : "••• Show quoted text"}
      </button>
      {shown ? (
        <blockquote className="whitespace-pre-line border-ring-line border-l-2 py-0.5 pl-3.5 text-[14px] text-ink-muted leading-[22px] [overflow-wrap:anywhere]">
          {quoted}
        </blockquote>
      ) : null}
    </>
  );
}
