import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { ApiKeysBody } from "@/ledger/features/settings/api-keys/api-keys-body";
import { CreateKeyDialog } from "@/ledger/features/settings/api-keys/create-key-dialog";
import { appsOptions, keysOptions } from "@/ledger/queries/settings-queries";

const routeApi = getRouteApi("/settings/api-keys");

export function ApiKeysPage() {
  const { data: keys } = useSuspenseQuery(keysOptions());
  const { data: apps } = useSuspenseQuery(appsOptions());
  const navigate = routeApi.useNavigate();

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>API keys</Panel.Title>
      </Panel.Header>
      <ApiKeysBody
        apps={apps.items}
        key={keys.items.length > 0 ? "keys" : "empty"}
        keys={keys.items}
        onCreate={() => navigate({ search: { create: true } })}
      />
      <CreateKeyDialog />
    </Panel>
  );
}
