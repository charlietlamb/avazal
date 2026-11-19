import type { WorkItem } from "@avazal/schema/tasks/work";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { useId } from "react";
import { useMergeRule } from "@/tasks/api/use-merge-rule";

export function TaskMergeRule({ work }: { readonly work: WorkItem }) {
  const labelId = useId();
  const detailId = useId();
  const save = useMergeRule(work);
  const enabled = save.isPending
    ? save.variables.enabled
    : work.mergeRule.enabled;
  const detail = enabled
    ? "Waiting for a linked branch."
    : "Complete when a linked PR merges.";
  return (
    <section
      aria-label="GitHub"
      className="flex shrink-0 flex-col gap-1 px-5 pb-3"
    >
      <div className="flex h-7 items-center text-ink-muted text-xs leading-4">
        GitHub
      </div>
      <div className="flex min-h-13 items-center gap-4 border-subtle border-t pt-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.75">
          <div
            className="font-medium text-ink-body text-label leading-5"
            id={labelId}
          >
            Auto-complete on merge
          </div>
          <div
            aria-live="polite"
            className="text-ink-muted text-xs leading-4"
            id={detailId}
          >
            {save.isError ? "Couldn’t save. Try again." : detail}
          </div>
        </div>
        <Switch
          aria-busy={save.isPending}
          aria-describedby={detailId}
          aria-disabled={save.isPending}
          aria-labelledby={labelId}
          checked={enabled}
          onCheckedChange={(next) => {
            if (!save.isPending) {
              save.mutate({ id: work.id, enabled: next });
            }
          }}
        />
      </div>
    </section>
  );
}
