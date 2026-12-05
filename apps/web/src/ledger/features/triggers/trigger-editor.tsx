import { useSuspenseQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { Trigger } from "@/ledger/api/contract/trigger";
import { Button } from "@/ledger/components/controls/button";
import { ComposerPrompt } from "@/ledger/features/triggers/composer-prompt";
import { ComposerTitle } from "@/ledger/features/triggers/composer-title";
import { EventPicker } from "@/ledger/features/triggers/event-picker";
import {
  MODEL_OPTIONS,
  useTriggerForm,
} from "@/ledger/features/triggers/use-trigger-form";
import { triggerEventsOptions } from "@/ledger/queries/trigger-queries";

export function TriggerEditor({ trigger }: { readonly trigger?: Trigger }) {
  const form = useTriggerForm(trigger);
  const { data: events } = useSuspenseQuery(triggerEventsOptions());
  const composer = useRef<HTMLDivElement>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(field) => (
          <ComposerTitle
            aria-label="Trigger name"
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            placeholder="Name this trigger"
            value={field.state.value}
          />
        )}
      </form.Field>
      <div
        className="mt-5 flex flex-col rounded-lg bg-alpha-4 shadow-[inset_0_0_0_0.5px_var(--color-border)]"
        ref={composer}
      >
        <form.Field name="prompt">
          {(field) => (
            <ComposerPrompt
              aria-label="Instructions"
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Describe what should happen when the trigger fires"
              value={field.state.value}
            />
          )}
        </form.Field>
        <div className="flex items-center gap-1.5 py-2 pr-2 pl-2.5">
          <form.Field name="when">
            {(field) => (
              <EventPicker
                anchor={composer}
                events={events.items}
                onValueChange={field.handleChange}
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.AppField name="model">
            {(field) => (
              <field.SelectField
                aria-label="Model"
                options={MODEL_OPTIONS}
                variant="ghost"
              />
            )}
          </form.AppField>
          <div className="grow basis-0" />
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button
                className="rounded-md px-3"
                disabled={isSubmitting}
                type="submit"
                variant={trigger ? "ink" : "primary"}
              >
                {trigger ? "Save" : "Create"}
              </Button>
            )}
          </form.Subscribe>
        </div>
      </div>
    </form>
  );
}
