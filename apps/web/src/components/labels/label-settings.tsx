import { LabelSettingsBody } from "@/components/labels/label-settings-body";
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
  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-light text-3xl tracking-tight">Labels</h1>
        <p className="max-w-xl text-[13px] text-ink-muted leading-5">
          Avazal reads each new email and adds a label when it matches your
          description. Labels show up as views in your inbox.
        </p>
      </header>
      {labels.status === "loading" ? (
        <div className="h-64 rounded-xl bg-panel shadow-panel" />
      ) : null}
      {labels.status === "error" ? (
        <p className="text-[13px] text-ink-faint leading-[18px]">
          Couldn't load your labels.{" "}
          <button
            className="text-ink-secondary underline-offset-2 hover:underline"
            onClick={actions.retry}
            type="button"
          >
            Try again
          </button>
        </p>
      ) : null}
      {labels.status === "ready" ? (
        <LabelSettingsBody
          actions={actions}
          editing={editing}
          initialPreview={initialPreview}
          labels={labels.labels}
        />
      ) : null}
    </section>
  );
}
