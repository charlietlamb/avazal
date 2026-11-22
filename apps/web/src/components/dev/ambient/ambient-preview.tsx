import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { ShadowLabelsTable } from "@/components/dev/ambient/shadow-labels-table";
import { ShadowSummary } from "@/components/dev/ambient/shadow-summary";
import { useShadowLabels } from "@/components/dev/ambient/use-shadow-labels";
import type { AmbientState } from "@/components/dev/dev-states";

function ShadowBody({ state }: { readonly state: AmbientState }) {
  const { labels, pending, failed } = useShadowLabels(state);
  if (failed) {
    return (
      <EmptyState>
        <EmptyState.Title>Couldn't load labels</EmptyState.Title>
        <EmptyState.Description>
          Sign in as an admin of an organization with chat connected.
        </EmptyState.Description>
      </EmptyState>
    );
  }
  if (!pending && labels.length === 0) {
    return (
      <EmptyState>
        <EmptyState.Title>No labels today</EmptyState.Title>
        <EmptyState.Description>
          Live chat and mail messages are labelled as they arrive.
        </EmptyState.Description>
      </EmptyState>
    );
  }
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <ShadowSummary labels={labels} />
      <ShadowLabelsTable labels={labels} />
    </div>
  );
}

export function AmbientPreview({ state }: { readonly state: AmbientState }) {
  return (
    <main className="flex h-dvh flex-col gap-4 bg-background p-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-medium text-ink text-title">Ambient · shadow</h1>
        <p className="text-ink-muted text-xs">
          Labels and trigger matches from the last 24 hours. Nothing here is
          shown to people or starts a run.
        </p>
      </header>
      <ShadowBody state={state} />
    </main>
  );
}
