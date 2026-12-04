import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";
import type { Trigger } from "@/ledger/api/contract/trigger";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  createTriggerMutation,
  triggerKeys,
  updateTriggerMutation,
} from "@/ledger/queries/trigger-queries";

export const MODEL_OPTIONS = ["Opus 5.5", "Sonnet 5.5", "Haiku 5.5"].map(
  (model) => ({ label: model, value: model })
);

const Filled = Schema.Trim.pipe(Schema.nonEmptyString());

const triggerSchema = Schema.standardSchemaV1(
  Schema.Struct({
    name: Filled,
    prompt: Filled,
    model: Schema.NonEmptyString,
    when: Schema.mutable(Schema.Array(Schema.String)).pipe(Schema.minItems(1)),
  })
);

export function useTriggerForm(trigger?: Trigger) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    ...createTriggerMutation(),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: triggerKeys.all });
      await navigate({
        to: "/triggers/$triggerId",
        params: { triggerId: created.id },
      });
    },
  });
  const update = useMutation({
    ...updateTriggerMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: triggerKeys.all }),
  });
  return useLedgerForm({
    defaultValues: {
      name: trigger?.name ?? "",
      prompt: trigger?.prompt ?? "",
      model: trigger?.model ?? MODEL_OPTIONS[0].value,
      when: trigger?.when.map((event) => event.id) ?? [],
    },
    validators: { onSubmit: triggerSchema },
    onSubmit: async ({ value }) => {
      if (trigger) {
        await update.mutateAsync({ id: trigger.id, ...value });
        return;
      }
      await create.mutateAsync(value);
    },
  });
}
