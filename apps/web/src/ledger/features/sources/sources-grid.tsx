import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { CatalogEntry } from "@/ledger/api/contract/source";
import { StatusLabel } from "@/ledger/components/status/status-label";
import { PickBar } from "@/ledger/features/onboarding/pick-bar";
import { PickTile } from "@/ledger/features/onboarding/pick-tile";
import { TileBody } from "@/ledger/features/onboarding/tile-body";
import {
  TILE,
  TILE_CARD,
  TILE_IDLE,
} from "@/ledger/features/onboarding/tile-styles";
import { useProviders } from "@/ledger/features/onboarding/use-providers";
import type { SourceItem } from "@/ledger/features/sources/source-item";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import {
  isPersonal,
  type PersonalKind,
  useConnect,
} from "@/ledger/features/sources/use-connect";
import { useCreateSource } from "@/ledger/features/sources/use-create-source";
import { useSourceItems } from "@/ledger/features/sources/use-source-items";
import { useToggleSet } from "@/ledger/lib/use-toggle-set";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

const NOT_CONNECTED = (
  <span className="text-ink-faint text-xs">Not connected</span>
);

function ConnectedTile({ item }: { readonly item: SourceItem }) {
  const body = (
    <TileBody kind={item.kind} logo={item.logo} name={item.name}>
      <StatusLabel label={item.statusLabel} status={item.status} />
    </TileBody>
  );
  const className = cn(TILE, TILE_CARD, TILE_IDLE, "bg-alpha-4");
  return item.link ? (
    <Link {...item.link} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function CatalogTile({
  entry,
  busy,
  onClick,
}: {
  readonly entry: CatalogEntry;
  readonly busy: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-label={entry.name}
      className={cn(TILE, TILE_CARD, TILE_IDLE)}
      disabled={busy}
      onClick={onClick}
      type="button"
    >
      <TileBody kind={entry.kind} name={entry.name}>
        {NOT_CONNECTED}
      </TileBody>
    </button>
  );
}

function WebhookTile({ entry }: { readonly entry: CatalogEntry }) {
  const create = useCreateSource();
  return (
    <CatalogTile
      busy={create.isPending || create.isSuccess}
      entry={entry}
      onClick={() => create.mutate({ kind: "webhook", name: entry.name })}
    />
  );
}

function PersonalTile({
  entry,
  kind,
}: {
  readonly entry: CatalogEntry;
  readonly kind: PersonalKind;
}) {
  const connect = useConnect();
  return (
    <CatalogTile
      busy={connect.isPending || connect.isSuccess}
      entry={entry}
      onClick={() => connect.mutate({ kind })}
    />
  );
}

export function SourcesGrid() {
  const { data: catalog } = useSuspenseQuery(sourceCatalogOptions());
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const items = useSourceItems();
  const { providers } = useProviders();
  const { set, toggle, clear } = useToggleSet<(typeof providers)[number]>();
  const webhooks = catalog.items.filter(({ kind }) => kind === "webhook");
  const personal = catalog.items.flatMap((entry) =>
    isPersonal(entry.kind) &&
    entry.connects.includes("oauth") &&
    !providers.some((kind) => kind === entry.kind) &&
    !sources.items.some((source) => source.kind === entry.kind)
      ? [{ entry, kind: entry.kind }]
      : []
  );
  const picked = providers.filter((kind) => set.has(kind));
  return (
    <div className="flex grow flex-col pt-3 pb-7">
      <div className="flex flex-wrap gap-3">
        {items.map((item) => (
          <ConnectedTile item={item} key={item.id} />
        ))}
        {providers.map((kind) => (
          <PickTile
            aria-label={SOURCE_KIND_LABEL[kind]}
            card
            className={TILE_CARD}
            key={kind}
            onClick={() => toggle(kind)}
            picked={set.has(kind)}
          >
            <TileBody kind={kind} name={SOURCE_KIND_LABEL[kind]}>
              {set.has(kind) ? (
                <span className="text-ink-secondary text-xs">Picked</span>
              ) : (
                NOT_CONNECTED
              )}
            </TileBody>
          </PickTile>
        ))}
        {personal.map(({ entry, kind }) => (
          <PersonalTile entry={entry} key={entry.id} kind={kind} />
        ))}
        {webhooks.map((entry) => (
          <WebhookTile entry={entry} key={entry.id} />
        ))}
      </div>
      {picked.length > 0 ? <PickBar onClear={clear} picked={picked} /> : null}
    </div>
  );
}
