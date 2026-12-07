import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import { isConnection } from "@/ledger/api/contract/source";
import { LedgerError } from "@/ledger/api/ledger-error";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import {
  findSource,
  replaceSource,
} from "@/ledger/api/mock/handlers/source-handlers";

export const connectionHandlers = {
  "sources.connect": (store, { kind, id }) => {
    const source = store.sources.find(
      (candidate) =>
        candidate.kind === kind &&
        isConnection(candidate) &&
        (id === undefined || candidate.id === id)
    );
    if (source === undefined && id === undefined) {
      return { url: `/sources?${kind}=connected` };
    }
    const connection = found("sources.connect", source, id ?? kind);
    replaceSource(store, {
      ...connection,
      enabled: true,
      status: connection.lastEvent ? "live" : "waiting",
    });
    return { url: `/sources?${kind}=connected&source=${connection.id}` };
  },
  "sources.disconnect": (store, input) => {
    const source = findSource("sources.disconnect", store, input.id);
    if (!isConnection(source)) {
      throw new LedgerError("sources.disconnect", 409, {
        _tag: "KindUnsupported",
      });
    }
    replaceSource(
      store,
      source.kind === "slack"
        ? {
            ...source,
            slack: {
              ...source.slack,
              ...(input.organization
                ? { organization: false }
                : { connected: false }),
            },
          }
        : { ...source, enabled: false, status: "disconnected" }
    );
    return input;
  },
  "targets.list": (store, { sourceId }) => {
    findSource("targets.list", store, sourceId);
    return { items: store.targets[sourceId] ?? [], nextCursor: null };
  },
  "targets.set": (store, { sourceId, ids }) => {
    const source = findSource("targets.set", store, sourceId);
    const known = new Set((store.targets[sourceId] ?? []).map(({ id }) => id));
    if (!ids.every((id) => known.has(id))) {
      throw new LedgerError("targets.set", 422, { _tag: "NotChoosable" });
    }
    const chosen = new Set(ids);
    const targets = (store.targets[sourceId] ?? []).map((target) => ({
      ...target,
      recorded: chosen.has(target.id),
    }));
    store.targets = { ...store.targets, [sourceId]: targets };
    if (source.kind === "github" && source.github.via === "app") {
      replaceSource(store, {
        ...source,
        github: { ...source.github, repositories: ids.length },
      });
    }
    return { sourceId, ids };
  },
} satisfies Partial<HandlersOf<DashboardOperations>>;
