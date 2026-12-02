import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import type { Icon } from "@phosphor-icons/react";
import { useState } from "react";
import { ApiKeyLine } from "@/components/settings/api-keys/api-key-line";

export function RevocableRow({
  action,
  description,
  icon,
  name,
  onRevoke,
  warning,
}: {
  readonly action: string;
  readonly description: string;
  readonly icon: Icon;
  readonly name: string;
  readonly onRevoke: () => Promise<void>;
  readonly warning: string;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <ApiKeyLine
        action={
          <Button
            onClick={() => setConfirming(true)}
            size="mail"
            variant="line"
          >
            {action}
          </Button>
        }
        description={description}
        icon={icon}
        name={name}
      />
      <ConfirmDialog
        confirmLabel={action}
        description={warning}
        onClose={() => setConfirming(false)}
        onConfirm={onRevoke}
        open={confirming}
        title={`${action} ${name}?`}
        tone="destructive"
      />
    </>
  );
}
