import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { DescribeExamples } from "@/components/triggers/describe/describe-examples";
import { DescribeResult } from "@/components/triggers/describe/describe-result";
import { useDescribeBox } from "@/triggers/use-describe-box";

const PLACEHOLDER = {
  bar: "Describe a new trigger, like “when a bug is reported in #support, draft a fix”",
  hero: "When a bug is reported in #support, draft a fix",
} as const;

export function DescribeBox({
  linked,
  variant,
}: {
  readonly linked?: string;
  readonly variant: keyof typeof PLACEHOLDER;
}) {
  const box = useDescribeBox(linked);
  const hero = variant === "hero";
  const submit = () => box.form.handleSubmit();
  return (
    <>
      <section
        className="flex shrink-0 flex-col rounded-panel bg-raised shadow-card"
        data-design="describe-box"
      >
        <form
          className={cn(
            "flex shrink-0 items-center gap-2.5 pr-1.5 pl-3.5",
            hero ? "h-12" : "h-10"
          )}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <PlusIcon className="size-3.5 shrink-0 text-ink-faint" />
          <box.form.Field name="text">
            {(field) => (
              <input
                aria-label="Describe a trigger"
                className={cn(
                  "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-faint",
                  hero ? "text-message" : "text-label leading-4.5"
                )}
                maxLength={1000}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder={PLACEHOLDER[variant]}
                value={field.state.value}
              />
            )}
          </box.form.Field>
          {hero ? (
            <button
              className={buttonVariants({ size: "mail", variant: "tint" })}
              disabled={box.state.pending}
              type="submit"
            >
              Create
            </button>
          ) : null}
        </form>
        <DescribeResult box={box} />
      </section>
      {hero ? (
        <DescribeExamples
          onPick={(text) => {
            box.form.setFieldValue("text", text);
            submit();
          }}
        />
      ) : null}
    </>
  );
}
