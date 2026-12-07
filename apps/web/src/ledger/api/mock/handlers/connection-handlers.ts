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
    const source = found(
      "sources.connect",
      store.sources.find(
        (candidate) =>
          candidate.kind === kind &&
          isConnection(candidate) &&
          (id === undefined || candidate.id === id)
      ),
      id ?? kind
    );
    replaceSource(store, {
      ...source,
      enabled: true,
      status: source.lastEvent ? "live" : "waiting",
    });
    return { url: `/sources?${kind}=connected&source=${source.id}` };
  },
  "sources.disconnect": (store, { id }) => {
    const source = findSource("sources.disconnect", store, id);
    if (source.kind === "slack" || !isConnection(source)) {
      throw new LedgerError("sources.disconnect", 409, {
        _tag: "KindUnsupported",
      });
    }
    replaceSource(store, { ...source, enabled: false, status: "disconnected" });
    return { id };
  },
  "targets.list": (store, { sourceId }) => {
    findSource("targets.list", store, sourceId);
    return { items: store.targets[sourceId] ?? [], nextCursor: null };
  },
  "targets.set": (store, { sourceId, ids }) => {
    const source = findSource("targets.set", store, sourceId);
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
