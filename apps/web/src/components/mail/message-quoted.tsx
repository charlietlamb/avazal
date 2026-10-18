import type { ThreadId } from "@avazal/schema/mail";
import { useMailUi } from "@/mail/use-mail-ui";

export function MessageQuoted({
  quoted,
  threadId,
}: {
  readonly quoted: readonly string[];
  readonly threadId: ThreadId;
}) {
  const { state, dispatch } = useMailUi();
  const shown = state.quoted === threadId;
  return (
    <>
      <button
        aria-expanded={shown}
        className="w-fit cursor-pointer text-left text-[13px] text-ink-faint leading-4 hover:text-ink-muted"
        onClick={() => dispatch({ type: "toggleQuoted", threadId })}
        type="button"
      >
        {shown ? "••• Hide quoted text" : "••• Show quoted text"}
      </button>
      {shown ? (
        <blockquote className="flex flex-col gap-2 border-ring-line border-l-2 py-0.5 pl-3.5">
          {quoted.map((line) => (
            <p className="text-[14px] text-ink-muted leading-[22px]" key={line}>
              {line}
            </p>
          ))}
        </blockquote>
      ) : null}
    </>
  );
}
