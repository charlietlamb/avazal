import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import type { Source } from "@/ledger/api/contract/source";
import { Menu } from "@/ledger/components/menu/menu";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import {
  disconnectSourceMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

export function SlackConnectionMenu({ source }: { readonly source: Source }) {
  const [editing, setEditing] = useState(false);
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    ...disconnectSourceMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  const { data: session } = useSuspenseQuery(sessionOptions());
  const active = source.status !== "disconnected";
  if (session.role === "member") {
    return null;
  }
  return (
    <>
      <ConnectionMenu
        consequence="This won’t remove the app in Slack or delete past events."
        name={source.name}
        onDisconnect={
          active
            ? () => disconnect.mutateAsync(source.id).then(() => undefined)
            : undefined
        }
      >
        {active ? (
          <Menu.Item onClick={() => setEditing(true)}>Edit channels…</Menu.Item>
        ) : null}
      </ConnectionMenu>
      <SlackScopeDialog
        confirmLabel="Save"
        onOpenChange={setEditing}
        open={editing}
        sourceId={source.id}
      />
    </>
  );
}
