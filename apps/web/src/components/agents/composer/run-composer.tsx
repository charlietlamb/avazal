import { deliveriesOf, HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { isFinal, type RunState } from "@avazal/schema/agents/runs/events";
import type { Delivery } from "@avazal/schema/agents/runs/harness";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useForm } from "@tanstack/react-form";
import { composerPlaceholder, DELIVERY_LABEL } from "@/agents/run-format";
import { useRunActions } from "@/agents/use-run-actions";
import { DeliveryMenu } from "@/components/agents/composer/delivery-menu";
import {
  PROMPT_CARD,
  PROMPT_INPUT,
} from "@/components/agents/composer/prompt-card";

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
      <div className={cn(PROMPT_CARD, ended && "opacity-60")}>
        <form.Field name="text">
          {(field) => (
            <textarea
              aria-label="Message the agent"
              className={cn(PROMPT_INPUT, "max-h-40 min-h-11")}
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
        <div className="flex h-9 items-center justify-end px-1.5">
          <form.Subscribe
            selector={(state) => ({
              delivery: state.values.delivery,
              ready: state.values.text.trim() !== "" && !ended,
            })}
          >
            {({ delivery, ready }) => (
              <span
                className={cn(
                  "flex h-6 shrink-0 items-center rounded-sm transition-colors duration-150",
                  ready
                    ? "bg-brand text-primary-foreground"
                    : "bg-disabled text-disabled-foreground"
                )}
              >
                <button
                  aria-keyshortcuts="Enter"
                  className={cn(
                    "group/button flex h-6 items-center gap-1.5 px-2 font-medium text-xs outline-none disabled:cursor-default",
                    options.length > 1 ? "rounded-l-sm" : "rounded-sm",
                    FOCUS_RING
                  )}
                  disabled={!ready}
                  type="submit"
                >
                  {DELIVERY_LABEL[delivery].name}
                  <Kbd aria-hidden variant="brand-tile">
                    ↵
                  </Kbd>
                </button>
                {options.length > 1 ? (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "h-3 w-px shrink-0",
                        ready ? "bg-brand-key" : "bg-border"
                      )}
                    />
                    <form.Field name="delivery">
                      {(field) => (
                        <DeliveryMenu
                          onChange={field.handleChange}
                          options={options}
                          value={field.state.value}
                        />
                      )}
                    </form.Field>
                  </>
                ) : null}
              </span>
            )}
          </form.Subscribe>
        </div>
      </div>
    </form>
  );
}
