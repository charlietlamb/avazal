import { deliveriesOf, HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { isFinal, type RunState } from "@avazal/schema/agents/runs/events";
import type { Delivery } from "@avazal/schema/agents/runs/harness";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowUpIcon, PlusIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import { composerPlaceholder } from "@/agents/run-format";
import { useRunActions } from "@/agents/use-run-actions";
import { DeliveryMenu } from "@/components/agents/composer/delivery-menu";

export function RunComposer({
  run,
  state,
}: {
  readonly run: RunView;
  readonly state: RunState;
}) {
  const { name } = HARNESS_INFO[run.harness];
  const options = deliveriesOf(run.harness, run.credentialId);
  const actions = useRunActions(run.id);
  const ended = isFinal(state);
  const form = useForm({
    defaultValues: { delivery: options[0] as Delivery, text: "" },
    onSubmit: ({ value }) =>
      value.text.trim() === "" || ended
        ? undefined
        : actions.send(value.text.trim(), value.delivery).then(
            () => form.reset(),
            () => undefined
          ),
  });
  return (
    <form
      className="mx-auto w-full max-w-150 shrink-0 px-4 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <div
        className={cn(
          "flex flex-col rounded-lg bg-raised ring-1 ring-border ring-inset transition-[box-shadow] duration-150 focus-within:ring-edge",
          ended && "opacity-60"
        )}
      >
        <form.Field name="text">
          {(field) => (
            <textarea
              aria-label="Message the agent"
              className="field-sizing-content max-h-40 min-h-11 w-full resize-none bg-transparent px-3 pt-2.5 text-ink text-label leading-5 outline-none placeholder:text-ink-subtle"
              disabled={ended}
              onChange={(event) => field.handleChange(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  form.handleSubmit().catch(() => undefined);
                }
              }}
              placeholder={composerPlaceholder(name, state, options)}
              rows={1}
              value={field.state.value}
            />
          )}
        </form.Field>
        <div className="flex h-9 items-center gap-1 px-1.5">
          <IconButton
            aria-label="Add context"
            disabled
            look="bare-xs"
            type="button"
          >
            <PlusIcon />
          </IconButton>
          <span className="flex-1" />
          <form.Field name="delivery">
            {(field) => (
              <DeliveryMenu
                onChange={field.handleChange}
                options={options}
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.Subscribe
            selector={(state) => state.values.text.trim() !== "" && !ended}
          >
            {(ready) => (
              <button
                aria-keyshortcuts="Enter"
                aria-label="Send"
                className={cn(
                  "flex size-6 items-center justify-center rounded-full outline-none transition-colors",
                  FOCUS_RING,
                  ready
                    ? "bg-brand text-primary-foreground"
                    : "bg-disabled text-disabled-foreground"
                )}
                disabled={!ready}
                type="submit"
              >
                <ArrowUpIcon className="size-3" weight="bold" />
              </button>
            )}
          </form.Subscribe>
        </div>
      </div>
    </form>
  );
}
