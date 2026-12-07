import type { ReactNode } from "react";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";

const SKELETON_WIDTHS = ["w-14", "w-21", "w-18", "w-22"] as const;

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

export function RecordRow({
  kind,
  title,
  meta,
  loading = false,
  children,
}: {
  readonly kind: SourceKind;
  readonly title: string;
  readonly meta?: string;
  readonly loading?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <section
      aria-busy={loading || undefined}
      aria-label={title}
      className="flex items-start gap-3.5 border-border-subtle border-b py-3.5 last:border-b-0"
    >
      <SourceTile kind={kind} size={32} />
      <div className="flex min-w-0 grow flex-col gap-2">
        <div className="flex h-5 items-center gap-2">
          <h3 className="grow font-medium text-ink text-sm">{title}</h3>
          {meta === undefined ? null : (
            <span className="text-ink-faint text-label">{meta}</span>
          )}
        </div>
        <div className="flex min-h-5.5 flex-wrap gap-1.5">
          {loading ? <RecordSkeleton /> : children}
        </div>
      </div>
    </section>
  );
}
