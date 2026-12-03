import {
  LinkTitles,
  MAX_TITLE_URLS,
} from "@avazal/schema/mail/api/link-titles";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";
import { keyedBatcher } from "@/lib/network/keyed-batch";

const MAX_PARALLEL_BATCHES = 3;
const TITLE_GC_MS = 60 * 60 * 1000;
const decodeTitles = Schema.decodeUnknownSync(LinkTitles);

const titleBatched = keyedBatcher(
  MAX_TITLE_URLS,
  async (urls: readonly string[]) => {
    try {
      const response = await request(
        "/v1/links/titles",
        jsonBody("POST", { urls })
      );
      const titles = decodeTitles(await response.json());
      return urls.map((url) => titles[url] ?? null);
    } catch {
      return urls.map(() => null);
    }
  },
  MAX_PARALLEL_BATCHES
);

export const linkTitleQuery = (url: string | null) =>
  queryOptions({
    queryKey: ["link-title", url],
    queryFn: url === null ? skipToken : () => titleBatched(url, url),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: TITLE_GC_MS,
    retry: false,
  });
