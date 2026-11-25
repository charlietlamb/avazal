import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import {
  MAX_RESOLVE_URLS,
  type ResolvedRefs,
} from "@avazal/schema/refs/refs-api";
import { keyedBatcher } from "@/lib/network/keyed-batch";

interface RefLookup {
  readonly key: string;
  readonly url: string;
}

type Resolve = (urls: readonly string[]) => Promise<ResolvedRefs>;

export const refBatcher = (resolveUrls: Resolve) => {
  const batch = keyedBatcher<RefLookup, ObjectSummary | null>(
    MAX_RESOLVE_URLS,
    async (lookups) => {
      const resolved = await resolveUrls(lookups.map(({ url }) => url));
      return lookups.map(({ key }) => resolved[key] ?? null);
    }
  );
  return (key: string, url: string) => batch(key, { key, url });
};
