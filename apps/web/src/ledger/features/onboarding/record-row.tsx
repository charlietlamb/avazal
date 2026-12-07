import { Pill } from "@avazal/ui/components/pill/pill";
import type { ReactNode } from "react";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import type { Provider } from "@/ledger/features/onboarding/providers";

const SKELETON_WIDTHS = ["w-14", "w-21", "w-18", "w-22"] as const;

const TITLE: Readonly<Record<Provider, string>> = {
  slack: "Slack channels",
  github: "GitHub repositories",
  linear: "Linear teams",
};

function RecordSkeleton() {
  return (
    <>
      {SKELETON_WIDTHS.map((width) => (
        <span
          className={`h-5.5 shrink-0 rounded-sm bg-soft ${width}`}
          key={width}
        />
      ))}
    </>
  );
}

function RecordFailure({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <>
      <span className="flex h-5.5 items-center text-ink-secondary text-xs">
        Couldn’t load
      </span>
      <Pill
        onClick={onRetry}
        render={<button type="button" />}
        variant="action"
      >
        Retry
      </Pill>
    </>
  );
}

function rowBody(
  loading: boolean,
  onRetry: (() => void) | undefined,
  children: ReactNode
) {
  if (onRetry !== undefined) {
    return <RecordFailure onRetry={onRetry} />;
  }
  return loading ? <RecordSkeleton /> : children;
}

export function RecordRow({
  kind,
  meta,
  loading = false,
  onRetry,
  children,
}: {
  readonly kind: Provider;
  readonly meta?: string;
  readonly loading?: boolean;
  readonly onRetry?: () => void;
  readonly children?: ReactNode;
}) {
  return (
    <section
      aria-busy={loading || undefined}
      aria-label={TITLE[kind]}
      className="flex items-start gap-3.5 border-border-subtle border-b py-3.5 last:border-b-0"
    >
      <SourceTile kind={kind} size={32} />
      <div className="flex min-w-0 grow flex-col gap-2">
        <div className="flex h-5 items-center gap-2">
          <h3 className="grow font-medium text-ink text-sm">{TITLE[kind]}</h3>
          {meta === undefined ? null : (
            <span className="text-ink-faint text-label">{meta}</span>
          )}
        </div>
        <div className="flex min-h-7 flex-wrap items-center gap-1.5">
          {rowBody(loading, onRetry, children)}
        </div>
      </div>
    </section>
  );
}
