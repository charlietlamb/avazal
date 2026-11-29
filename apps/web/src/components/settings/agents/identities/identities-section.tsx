import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { credentialsQuery } from "@/agents/agents-queries";
import { BotBanner } from "@/components/settings/agents/identities/bot-banner";
import { IdentityDialog } from "@/components/settings/agents/identities/identity-dialog";
import { IdentityEmpty } from "@/components/settings/agents/identities/identity-empty";
import { IdentityRow } from "@/components/settings/agents/identities/identity-row";
import { LocalMcpCard } from "@/components/settings/agents/local-mcp-card";
import { CreateKeyDialog } from "@/components/settings/api-keys/create-key-dialog";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { useAgentIdentities } from "@/settings/agents/use-agent-identities";
import { useBot } from "@/settings/agents/use-bot";

type Open =
  | { readonly _tag: "None" }
  | { readonly _tag: "Edit"; readonly identity: AgentIdentity | undefined }
  | { readonly _tag: "Key"; readonly identity: AgentIdentity }
  | { readonly _tag: "Delete"; readonly identity: AgentIdentity };

const NONE: Open = { _tag: "None" };

export function IdentitiesSection() {
  const { identities, keyCount, remove } = useAgentIdentities();
  const connections = useQuery(credentialsQuery());
  const { bot, settled } = useBot();
  const workspaces = useWorkspaces();
  const [open, setOpen] = useState<Open>(NONE);
  const close = () => setOpen(NONE);
  return (
    <SettingsSection
      actions={
        <Button
          className="gap-1.5"
          onClick={() => setOpen({ _tag: "Edit", identity: undefined })}
          size="mail"
          variant="brand"
        >
          <PlusIcon className="size-3" />
          New identity
        </Button>
      }
      description="The names your agents post as in Slack and Avazal."
      section="agents"
    >
      <SettingsQueryState
        noun="identities"
        query={{
          data: settled && !workspaces.pending ? identities.data : undefined,
          error: identities.error,
          refetch: identities.refetch,
        }}
      >
        {(list) => (
          <>
            <BotBanner />
            <SettingsCard
              title="Identities"
              trailing={list.length === 0 ? undefined : `${list.length}`}
            >
              {list.length === 0 ? (
                <IdentityEmpty />
              ) : (
                list.map((identity) => (
                  <IdentityRow
                    bot={bot}
                    connections={connections.data ?? []}
                    identity={identity}
                    key={identity.id}
                    keys={keyCount(identity.id)}
                    onCreateKey={() => setOpen({ _tag: "Key", identity })}
                    onDelete={() => setOpen({ _tag: "Delete", identity })}
                    onEdit={() => setOpen({ _tag: "Edit", identity })}
                  />
                ))
              )}
            </SettingsCard>
            <LocalMcpCard identities={list} />
          </>
        )}
      </SettingsQueryState>
      <DialogPresence value={open._tag === "Edit" ? open : null}>
        {({ identity }) => (
          <IdentityDialog
            identity={identity}
            key={identity?.id ?? "new"}
            onClose={close}
            onDelete={(next) => setOpen({ _tag: "Delete", identity: next })}
            open={open._tag === "Edit"}
          />
        )}
      </DialogPresence>
      <DialogPresence value={open._tag === "Key" ? open : null}>
        {({ identity }) => (
          <CreateKeyDialog
            identity={identity}
            key={identity.id}
            onClose={close}
            open={open._tag === "Key"}
          />
        )}
      </DialogPresence>
      <DialogPresence value={open._tag === "Delete" ? open : null}>
        {({ identity }) => (
          <ConfirmDialog
            confirmLabel="Delete"
            description={`Keys for ${identity.name} stop working immediately. Messages it already posted stay.`}
            onClose={close}
            onConfirm={() => remove(identity.id)}
            open={open._tag === "Delete"}
            title={`Delete ${identity.name}?`}
            tone="destructive"
          />
        )}
      </DialogPresence>
    </SettingsSection>
  );
}
