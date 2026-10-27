import { Button } from "@avazal/ui/components/button";
import { List } from "@avazal/ui/components/list";
import { useEffect, useRef } from "react";
import { RecordStrip } from "@/components/settings/sending-health/record-strip";
import { SettingsLane } from "@/components/settings/settings-lane";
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
    <List.Row aria-label="Postmaster setup" role="region">
      <List.Content>
        <List.Title>{copy.title}</List.Title>
        <List.Description>
          {copy.detail}
          {failed ? (
            <span className="mt-1 block text-destructive" role="alert">
              Couldn't reach Google Postmaster. Try again in a minute.
            </span>
          ) : null}
        </List.Description>
      </List.Content>
      <SettingsLane kind="status">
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
      </SettingsLane>
      {setup._tag === "Verifying" ? (
        <div className="mt-1 basis-full">
          <RecordStrip record={setup.record} />
        </div>
      ) : null}
    </List.Row>
  );
}
