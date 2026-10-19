import type { PostmasterSetup } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { ChartLineIcon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import { postmasterCopy } from "@/settings/postmaster-view";

const VERIFY_EVERY_MS = 15_000;

export function PostmasterCard({
  busy,
  failed,
  onSetUp,
  setup,
}: {
  readonly busy: boolean;
  readonly failed: boolean;
  readonly onSetUp: () => void;
  readonly setup: PostmasterSetup;
}) {
  const verifying = setup._tag === "Verifying";
  const latest = useRef(onSetUp);
  latest.current = onSetUp;
  useEffect(() => {
    if (!verifying) {
      return;
    }
    const timer = window.setInterval(() => latest.current(), VERIFY_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [verifying]);
  const copy = postmasterCopy(setup);
  if (copy === undefined) {
    return null;
  }
  const act =
    setup._tag === "NeedsPermission"
      ? () => startPermissionUpdate("postmaster", setup.accountId)
      : onSetUp;
  return (
    <section
      aria-label="Google Postmaster"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[10px] border border-border bg-panel px-4 py-3"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <ChartLineIcon
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-icon"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-medium text-[13px] text-ink leading-5">
            {copy.title}
          </p>
          <p className="text-ink-muted text-xs leading-4">{copy.detail}</p>
          {failed ? (
            <p className="text-destructive text-xs leading-4" role="alert">
              Couldn't reach Google Postmaster. Try again in a minute.
            </p>
          ) : null}
        </div>
      </div>
      <Button
        disabled={busy && setup._tag !== "NeedsPermission"}
        onClick={act}
        size="mail"
        variant={setup._tag === "NeedsPermission" ? "brand" : "line"}
      >
        {busy && setup._tag !== "NeedsPermission" ? copy.busy : copy.action}
      </Button>
    </section>
  );
}
