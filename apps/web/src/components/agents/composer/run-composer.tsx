import type { Delivery } from "@avazal/harnesses/schema/harness";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Button } from "@avazal/ui/components/buttons/button";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { cn } from "@avazal/ui/lib/utils";
import { StopIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import type { Array as Arr } from "effect";
import { composerPlaceholder, DELIVERY_LABEL } from "@/agents/run-format";
import { useRunActions } from "@/agents/use-run-actions";
import { DeliveryMenu } from "@/components/agents/composer/delivery-menu";
import { RunPromptInput } from "@/components/agents/composer/run-prompt-input";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";

export function RunComposer({
  onStop,
  options,
  run,
  state,
}: {
  readonly onStop: () => void;
  readonly options: Arr.NonEmptyReadonlyArray<Delivery>;
  readonly run: RunView;
  readonly state: RunState;
}) {
  const { name } = HARNESS_INFO[run.harness];
  const actions = useRunActions(run.id);
  const form = useForm({
    defaultValues: { delivery: options[0], text: "" },
    onSubmit: ({ value }) =>
      value.text.trim() === ""
        ? undefined
        : actions.send(value.text.trim(), value.delivery).then(
            () => form.reset(),
            () => undefined
          ),
  });
  const submit = () => form.handleSubmit().catch(() => undefined);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ComposerFrame className="rounded-panel">
        <form.Field name="text">
          {(field) => (
            <RunPromptInput
              aria-label="Message the agent"
              className="max-h-40 min-h-11 px-4 pt-3"
              onChange={(event) => field.handleChange(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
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
              <SendButton
                keys="enter"
                label={DELIVERY_LABEL[delivery].name}
                onSubmit={submit}
                ready={ready}
              >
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
              </SendButton>
            )}
          </form.Subscribe>
        </div>
      </ComposerFrame>
    </form>
  );
}
