import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { Delivery } from "@avazal/schema/agents/runs/harness";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Button } from "@avazal/ui/components/buttons/button";
import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { StopIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import { Option } from "effect";
import { composerPlaceholder, DELIVERY_LABEL } from "@/agents/run-format";
import { useRunActions } from "@/agents/use-run-actions";
import { DeliveryMenu } from "@/components/agents/composer/delivery-menu";
import { PROMPT_INPUT } from "@/components/agents/composer/prompt-card";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";

export function RunComposer({
  onStop,
  run,
  state,
}: {
  readonly onStop: () => void;
  readonly run: RunView;
  readonly state: RunState;
}) {
  const { name } = HARNESS_INFO[run.harness];
  const options = Option.match(routeOf(run.harness, run.access), {
    onNone: (): readonly Delivery[] => [],
    onSome: ({ delivery }) => delivery,
  });
  const actions = useRunActions(run.id);
  const form = useForm({
    defaultValues: { delivery: options[0] as Delivery, text: "" },
    onSubmit: ({ value }) =>
      value.text.trim() === ""
        ? undefined
        : actions.send(value.text.trim(), value.delivery).then(
            () => form.reset(),
            () => undefined
          ),
  });
  if (run.deviceId !== null || options.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-160 shrink-0 items-center justify-end gap-3 px-6 pb-6">
        <p className="text-muted-foreground text-xs">
          Follow-ups aren't available for this run.
        </p>
        <Button onClick={onStop} size="mail-sm" type="button" variant="line">
          <StopIcon className="size-2.5" weight="fill" />
          Stop
        </Button>
      </div>
    );
  }
  return (
    <form
      className="mx-auto w-full max-w-160 shrink-0 px-6 pb-6"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <div className={COMPOSER_CARD}>
        <form.Field name="text">
          {(field) => (
            <textarea
              aria-label="Message the agent"
              className={cn(PROMPT_INPUT, "max-h-40 min-h-11 px-4 pt-3")}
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
        <div className="flex h-10 items-center justify-end gap-1.5 px-2">
          <Button onClick={onStop} size="mail-sm" type="button" variant="line">
            <StopIcon className="size-2.5" weight="fill" />
            Stop
          </Button>
          <form.Subscribe
            selector={(formState) => ({
              delivery: formState.values.delivery,
              ready: formState.values.text.trim() !== "",
            })}
          >
            {({ delivery, ready }) => (
              <span
                className={cn(
                  "flex h-6 shrink-0 items-center rounded-sm transition-colors",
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
