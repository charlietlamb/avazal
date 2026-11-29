import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toAppError } from "@/errors/app-error";
import { hasStatus } from "@/lib/network/api";
import {
  saveFailure,
  useDescribeTrigger,
  useSaveTrigger,
} from "@/triggers/triggers-queries";

const failureOf = (error: unknown) => {
  if (hasStatus(error, 403)) {
    return "Triggers aren't on for this workspace yet. Nothing was saved.";
  }
  const appError = toAppError(error);
  if (appError._tag === "RateLimited") {
    const seconds = Math.max(1, Math.ceil(appError.retryAfterSeconds ?? 60));
    return `Too many rules described just now. Try again in ${seconds}s.`;
  }
  return "Couldn't turn that into a rule. Try again.";
};

export function useDescribeBox(linked: string | undefined) {
  const navigate = useNavigate();
  const describe = useDescribeTrigger();
  const save = useSaveTrigger(null);
  const reply = describe.data;
  const current =
    reply?._tag === "Drafted" ? reply.draft : describe.variables?.current;
  const form = useAppForm({
    defaultValues: { text: linked ?? "" },
    onSubmit: ({ value }) => {
      const text = value.text.trim();
      if (text.length > 0) {
        describe.mutate({ text, current });
      }
    },
  });
  const text = useStore(form.store, (state) => state.values.text);
  const submitted = useRef(false);
  useEffect(() => {
    if (linked === undefined || submitted.current) {
      return;
    }
    submitted.current = true;
    form.handleSubmit();
    navigate({ replace: true, search: {}, to: "/settings/triggers" });
  }, [form, linked, navigate]);
  const clear = () => {
    describe.reset();
    save.reset();
    form.reset({ text: "" });
  };
  return {
    state: {
      failure: describe.isError ? failureOf(describe.error) : null,
      pending: describe.isPending,
      reply,
      saveFailure: saveFailure(save),
      saving: save.isPending,
      text,
    },
    actions: {
      cancel: clear,
      choose: (choice: string) => {
        form.setFieldValue("text", `${text.trim()}, ${choice}`);
        form.handleSubmit();
      },
      edit: (draft: TriggerDraft) =>
        navigate({ search: { draft }, to: "/settings/triggers/new" }),
      save: (draft: TriggerDraft) => save.mutate(draft, { onSuccess: clear }),
    },
    form,
  };
}

export type DescribeBox = ReturnType<typeof useDescribeBox>;
