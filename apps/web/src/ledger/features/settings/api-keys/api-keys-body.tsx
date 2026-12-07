import { LEDGER_MCP_URL, LEDGER_REST_URL } from "@avazal/ledger/api/endpoints";
import { useState } from "react";
import type { ApiKey, ConnectedApp } from "@/ledger/api/contract/access";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { AppRow } from "@/ledger/features/settings/api-keys/app-row";
import { EndpointRow } from "@/ledger/features/settings/api-keys/endpoint-row";
import { KeyRow } from "@/ledger/features/settings/api-keys/key-row";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function ApiKeysBody({
  apps,
  keys,
  onCreate,
}: {
  readonly apps: readonly ConnectedApp[];
  readonly keys: readonly ApiKey[];
  readonly onCreate: () => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleKeys = keys.filter((key) =>
    key.name.toLowerCase().includes(needle)
  );

  return (
    <Settings>
      <Settings.Toolbar>
        {keys.length > 0 ? (
          <SearchBox
            className="w-65"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search keys"
            value={query}
          />
        ) : (
          <Settings.Empty className="h-7">No keys yet</Settings.Empty>
        )}
        <Button onClick={onCreate} variant="primary">
          <Icon glyph={plusGlyph} size={12} />
          Create key
        </Button>
      </Settings.Toolbar>
      {keys.length > 0 && (
        <Settings.Section title="Keys">
          {visibleKeys.map((key) => (
            <KeyRow apiKey={key} key={key.id} />
          ))}
          {visibleKeys.length === 0 && (
            <Settings.Empty>No keys match</Settings.Empty>
          )}
        </Settings.Section>
      )}
      {apps.length > 0 && (
        <Settings.Section title="Connected apps">
          {apps.map((app) => (
            <AppRow app={app} key={app.clientId} />
          ))}
        </Settings.Section>
      )}
      <Settings.Section title="Endpoints">
        <EndpointRow label="MCP server" url={LEDGER_MCP_URL} />
        <EndpointRow label="API" url={LEDGER_REST_URL} />
      </Settings.Section>
    </Settings>
  );
}
