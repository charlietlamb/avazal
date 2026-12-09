import type { ReactNode } from "react";
import { syncSkeletonPhase } from "@avazal/ui/lib/motion";

const SCOPE = [
  "contents pointer-events-none select-none **:text-clip!",
  "[&_:not([class*=skeleton-block],.skeleton-static,.skeleton-static_*)]:skeleton-flat",
  "[&_:is(div,span,p,a,button,h1,h2,h3,h4,dt,dd,time,code,kbd,label,li):not(:has(*),:empty,[class*=skeleton-block],.skeleton-static,.skeleton-static_*)]:skeleton-text",
  "[&_:is(input:not([type=hidden],[aria-hidden=true]),textarea):not([class*=skeleton-block],.skeleton-static_*)]:skeleton-text",
  "[&_:is(svg,img):not(.skeleton-static_*)]:invisible",
  "[&_[style*=background]:not(.skeleton-static_*)]:skeleton-paint",
].join(" ");

export function SkeletonScope({
  children,
  label,
  loading = true,
}: {
  readonly children: ReactNode;
  readonly label?: string;
  readonly loading?: boolean;
}) {
  return (
    <div
      aria-busy={loading || undefined}
      aria-label={loading ? label : undefined}
      className={loading ? SCOPE : "contents"}
      data-skeleton={loading ? "" : undefined}
      inert={loading}
      ref={syncSkeletonPhase}
      role={loading && label ? "status" : undefined}
    >
      {children}
    </div>
  );
}
