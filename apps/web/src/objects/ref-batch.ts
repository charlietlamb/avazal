import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import {
  MAX_RESOLVE_URLS,
  type ResolvedRefs,
} from "@avazal/schema/refs/refs-api";

interface Pending {
  readonly reject: (error: unknown) => void;
  readonly resolve: (summary: ObjectSummary | null) => void;
  readonly url: string;
}

type Resolve = (urls: readonly string[]) => Promise<ResolvedRefs>;

export const refBatcher = (resolveUrls: Resolve) => {
  let queue = new Map<string, Pending[]>();

  const flush = async () => {
    const batch = queue;
    queue = new Map();
    const keys = [...batch.keys()];
    for (let start = 0; start < keys.length; start += MAX_RESOLVE_URLS) {
      const chunk = keys.slice(start, start + MAX_RESOLVE_URLS);
      const waiting = chunk.flatMap((key) => batch.get(key) ?? []);
      try {
        const resolved = await resolveUrls(
          chunk.map((key) => batch.get(key)?.[0]?.url ?? "")
        );
        for (const key of chunk) {
          for (const pending of batch.get(key) ?? []) {
            pending.resolve(resolved[key] ?? null);
          }
        }
      } catch (error) {
        for (const pending of waiting) {
          pending.reject(error);
        }
      }
    }
  };

  return (key: string, url: string) =>
    new Promise<ObjectSummary | null>((resolve, reject) => {
      if (queue.size === 0) {
        setTimeout(flush, 0);
      }
      queue.set(key, [...(queue.get(key) ?? []), { url, resolve, reject }]);
    });
};
