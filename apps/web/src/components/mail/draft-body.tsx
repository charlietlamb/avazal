import type { Draft, ThreadId } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { useDraftEditor } from "@/mail/use-draft-editor";
import { useMailMutation } from "@/mail/use-mail-mutation";

export function DraftBody({
  threadId,
  draft,
  stale,
}: {
  readonly threadId: ThreadId;
  readonly draft: Draft;
  readonly stale: boolean;
}) {
  const { mutate } = useMailMutation();
  const { form, textarea } = useDraftEditor({
    initialBody: draft.body,
    onSave: (body) => mutate((client) => client.saveDraft(threadId, body)),
  });
  return (
    <div className="px-3.5 pt-3.5 pb-4">
      <form.Field name="body">
        {(field) => (
          <textarea
            aria-label="Draft reply"
            className={cn(
              "field-sizing-content w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-[22px] outline-none",
              stale ? "text-ink-faint" : "text-ink"
            )}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            ref={textarea}
            value={field.state.value}
          />
        )}
      </form.Field>
    </div>
  );
}
