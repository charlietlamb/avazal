import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { CodingAgentsSection } from "@/components/settings/agents/coding-agents-section";
import { IdentityDialog } from "@/components/settings/agents/identity-dialog";
import { IdentityRow } from "@/components/settings/agents/identity-row";
import { LocalMcpCard } from "@/components/settings/agents/local-mcp-card";
import { CreateKeyDialog } from "@/components/settings/api-keys/create-key-dialog";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { useAgentIdentities } from "@/settings/agents/use-agent-identities";

type Open =
  | { readonly _tag: "None" }
  | { readonly _tag: "Edit"; readonly identity: AgentIdentity | undefined }
  | { readonly _tag: "Key"; readonly identity: AgentIdentity }
  | { readonly _tag: "Delete"; readonly identity: AgentIdentity };

const NONE: Open = { _tag: "None" };

export function IdentitiesSection() {
  const { identities, keyCount, remove } = useAgentIdentities();
  const [open, setOpen] = useState<Open>(NONE);
  const close = () => setOpen(NONE);
  const current = open._tag === "None" ? undefined : open.identity;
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
      description="Give each agent its own name, avatar and permissions. It posts to Slack and Avazal as itself."
      section="agents"
    >
      <SettingsQueryState noun="identities" query={identities}>
        {(list) => (
          <>
            <SettingsCard
              title="Identities"
              trailing={list.length === 0 ? undefined : `${list.length}`}
            >
              {list.length === 0 ? (
                <List.Empty variant="inline">
                  <EmptyState.Title>No identities yet</EmptyState.Title>
                  <EmptyState.Description>
                    Create one for Claude Code, a Grok bot or your own scripts.
                  </EmptyState.Description>
                </List.Empty>
              ) : (
                list.map((identity) => (
                  <IdentityRow
                    identity={identity}
                    key={identity.id}
                    keys={keyCount(identity.id)}
                    onCreateKey={() => setOpen({ _tag: "Key", identity })}
                    onEdit={() => setOpen({ _tag: "Edit", identity })}
                  />
                ))
              )}
            </SettingsCard>
            <LocalMcpCard identities={list} />
          </>
        )}
      </SettingsQueryState>
      <CodingAgentsSection />
      <IdentityDialog
        identity={open._tag === "Edit" ? open.identity : undefined}
        key={open._tag === "Edit" ? (open.identity?.id ?? "new") : "closed"}
        onClose={close}
        onDelete={(identity) => setOpen({ _tag: "Delete", identity })}
        open={open._tag === "Edit"}
      />
      <CreateKeyDialog
        identity={open._tag === "Key" ? open.identity : undefined}
        key={open._tag === "Key" ? open.identity.id : "closed"}
        onClose={close}
        open={open._tag === "Key"}
      />
      <ConfirmDialog
        confirmLabel="Delete"
        description={`Keys for ${current?.name ?? "this identity"} stop working immediately. Messages it already posted stay.`}
        onClose={close}
        onConfirm={async () => {
          if (open._tag === "Delete") {
            await remove(open.identity.id);
          }
        }}
        open={open._tag === "Delete"}
        title={`Delete ${current?.name ?? "identity"}?`}
        tone="destructive"
      />
    </SettingsSection>
  );
}
