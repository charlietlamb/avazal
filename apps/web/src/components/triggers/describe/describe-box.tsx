import { PencilSimpleIcon } from "@phosphor-icons/react";
import { DescribeResult } from "@/components/triggers/describe/describe-result";
import { useDescribeBox } from "@/triggers/use-describe-box";

const PLACEHOLDER =
  "Describe a trigger, like “every weekday at 9, tell me what I missed”";

export function DescribeBox({ linked }: { readonly linked?: string }) {
  const box = useDescribeBox(linked);
  return (
    <section
      className="mt-1 mb-3 flex shrink-0 flex-col rounded-panel bg-panel shadow-card"
      data-design="describe-box"
    >
      <form
        className="flex h-10 shrink-0 items-center gap-2.5 pr-1.5 pl-3"
        onSubmit={(event) => {
          event.preventDefault();
          box.form.handleSubmit();
        }}
      >
        <PencilSimpleIcon className="size-3.5 shrink-0 text-ink-muted" />
        <box.form.Field name="text">
          {(field) => (
            <input
              aria-label="Describe a trigger"
              className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-faint"
              maxLength={1000}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder={PLACEHOLDER}
              value={field.state.value}
            />
          )}
        </box.form.Field>
      </form>
      <DescribeResult box={box} />
    </section>
  );
}
