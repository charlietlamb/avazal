import { LEDGER_MCP_URL, LEDGER_REST_URL } from "@avazal/ledger/api/endpoints";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { AppRow } from "@/ledger/features/settings/api-keys/app-row";
import { CreateKeyDialog } from "@/ledger/features/settings/api-keys/create-key-dialog";
import { EndpointRow } from "@/ledger/features/settings/api-keys/endpoint-row";
import { KeyRow } from "@/ledger/features/settings/api-keys/key-row";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { appsOptions, keysOptions } from "@/ledger/queries/settings-queries";

const routeApi = getRouteApi("/settings/api-keys");

export function ApiKeysPage() {
  const { data: keys } = useSuspenseQuery(keysOptions());
  const { data: apps } = useSuspenseQuery(appsOptions());
  const navigate = routeApi.useNavigate();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleKeys = keys.items.filter((key) =>
    key.name.toLowerCase().includes(needle)
  );

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>API keys</Panel.Title>
      </Panel.Header>
      <Settings>
        <Settings.Toolbar>
          <SearchBox
            className="w-65"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search keys"
            value={query}
          />
          <Button
            onClick={() => navigate({ search: { create: true } })}
            variant="primary"
          >
            <Icon glyph={plusGlyph} size={12} />
            Create key
          </Button>
        </Settings.Toolbar>
        <Settings.Section title="Keys">
          {visibleKeys.map((key) => (
            <KeyRow apiKey={key} key={key.id} />
          ))}
          {visibleKeys.length === 0 && (
            <Settings.Empty>
              {keys.items.length === 0 ? "No keys yet" : "No keys match"}
            </Settings.Empty>
          )}
        </Settings.Section>
        <Settings.Section title="Connected apps">
          {apps.items.map((app) => (
            <AppRow app={app} key={app.clientId} />
          ))}
          {apps.items.length === 0 && (
            <Settings.Empty>No connected apps</Settings.Empty>
          )}
        </Settings.Section>
        <Settings.Section title="Endpoints">
          <EndpointRow label="MCP server" url={LEDGER_MCP_URL} />
          <EndpointRow label="API" url={LEDGER_REST_URL} />
        </Settings.Section>
      </Settings>
      <CreateKeyDialog />
    </Panel>
  );
}
