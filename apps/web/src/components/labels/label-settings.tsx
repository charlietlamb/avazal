import { MAX_SMART_LABELS } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { LabelSettingsBody } from "@/components/labels/label-settings-body";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { LIMIT_MESSAGE } from "@/labels/label-save-error";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  LabelsState,
  PreviewResult,
} from "@/labels/label-settings-state";

export function LabelSettings({
  actions,
  editing,
  initialPreview = null,
  labels,
}: {
  readonly actions: LabelSettingsActions;
  readonly editing: LabelEditTarget | null;
  readonly initialPreview?: PreviewResult | null;
  readonly labels: LabelsState;
}) {
  const loaded = labels.status === "ready" ? labels.labels : undefined;
  const full = (loaded?.length ?? 0) >= MAX_SMART_LABELS;
  return (
    <SettingsSection
      actions={
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "text-ink-faint text-xs tabular-nums leading-4",
              loaded === undefined && "invisible"
            )}
          >
            {loaded?.length ?? 0} of {MAX_SMART_LABELS}
          </span>
          <Button
            disabled={loaded === undefined || full}
            onClick={() => actions.edit("new")}
            size="mail"
            title={full ? LIMIT_MESSAGE : undefined}
            variant="brand"
          >
            <PlusIcon />
            New label
          </Button>
        </div>
      }
      description="Avazal reads each new email and adds a label when it matches your description. Labels show up as views in your inbox."
      section="labels"
    >
      <SettingsQueryState
        noun="your labels"
        query={{
          data: loaded,
          error: labels.status === "error" ? labels.error : null,
          refetch: actions.retry,
        }}
        rows={3}
      >
        {(ready) => (
          <LabelSettingsBody
            actions={actions}
            editing={editing}
            initialPreview={initialPreview}
            labels={ready}
          />
        )}
      </SettingsQueryState>
      {full ? (
        <p className="-mt-6 text-ink-muted text-xs leading-4">
          {LIMIT_MESSAGE}
        </p>
      ) : null}
    </SettingsSection>
  );
}
