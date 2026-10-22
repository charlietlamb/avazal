import { Button } from "@avazal/ui/components/button";
import { useEffect, useRef } from "react";
import { RecordStrip } from "@/components/settings/sending-health/record-strip";
import { SettingsRow } from "@/components/settings/settings-row";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import { type PendingSetup, postmasterCopy } from "@/settings/postmaster-view";

const VERIFY_EVERY_MS = 15_000;

export function PostmasterSetupRow({
  busy,
  failed,
  onSetUp,
  setup,
}: {
  readonly busy: boolean;
  readonly failed: boolean;
  readonly onSetUp: () => void;
  readonly setup: PendingSetup;
}) {
  const verifying = setup._tag === "Verifying";
  const latest = useRef({ busy, onSetUp });
  latest.current = { busy, onSetUp };
  useEffect(() => {
    if (!verifying) {
      return;
    }
    const timer = window.setInterval(() => {
      if (!latest.current.busy) {
        latest.current.onSetUp();
      }
    }, VERIFY_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [verifying]);
  const copy = postmasterCopy(setup);
  const permission = setup._tag === "NeedsPermission";
  const pending = busy && !permission;
  return (
    <section aria-label="Postmaster setup">
      <SettingsRow
        description={
          <>
            {copy.detail}
            {failed ? (
              <span className="mt-1 block text-destructive" role="alert">
                Couldn't reach Google Postmaster. Try again in a minute.
              </span>
            ) : null}
          </>
        }
        status={
          <Button
            disabled={pending}
            onClick={
              permission
                ? () => startPermissionUpdate("postmaster", setup.accountId)
                : onSetUp
            }
            size="mail"
            variant={permission ? "brand" : "line"}
          >
            {pending ? copy.busy : copy.action}
          </Button>
        }
        title={copy.title}
      >
        {setup._tag === "Verifying" ? (
          <RecordStrip record={setup.record} />
        ) : null}
      </SettingsRow>
    </section>
  );
}
