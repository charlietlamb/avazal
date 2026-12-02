import type { GithubDraft } from "@avazal/schema/ambient/triggers/github-draft";
import { useForm, useStore } from "@tanstack/react-form";

export function useGithubTriggerDraft() {
  const form = useForm({ defaultValues: {} as GithubDraft });
  const draft = useStore(form.store, (state) => state.values);
  return {
    draft,
    actions: {
      repository: (installationId: string, id: string) => {
        form.setFieldValue("installationId", installationId);
        form.setFieldValue("repositoryIds", [id]);
        form.setFieldValue("baseRefs", undefined);
      },
      branch: (ref: string) => form.setFieldValue("baseRefs", [ref]),
      project: (id: string) => form.setFieldValue("projectScope", id),
      reset: () => form.reset(),
    },
  };
}

export type GithubDraftActions = ReturnType<
  typeof useGithubTriggerDraft
>["actions"];
