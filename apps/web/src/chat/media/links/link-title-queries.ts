import {
  LinkTitles,
  MAX_TITLE_URLS,
} from "@avazal/schema/mail/api/link-titles";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";

const TITLE_GC_MS = 60 * 60 * 1000;
const decodeTitles = Schema.decodeUnknownSync(LinkTitles);

type Waiting = (title: string | null) => void;

let queue = new Map<string, Waiting[]>();

const settle = (
  batch: ReadonlyMap<string, Waiting[]>,
  url: string,
  title: string | null
) => {
  for (const resolve of batch.get(url) ?? []) {
    resolve(title);
  }
};

const flush = async () => {
  const batch = queue;
  queue = new Map();
  const urls = [...batch.keys()];
  for (let start = 0; start < urls.length; start += MAX_TITLE_URLS) {
    const chunk = urls.slice(start, start + MAX_TITLE_URLS);
    try {
      const response = await request(
        "/v1/links/titles",
        jsonBody("POST", { urls: chunk })
      );
      const titles = decodeTitles(await response.json());
      for (const url of chunk) {
        settle(batch, url, titles[url] ?? null);
      }
    } catch {
      for (const url of chunk) {
        settle(batch, url, null);
      }
    }
  }
};

const titleBatched = (url: string) =>
  new Promise<string | null>((resolve) => {
    if (queue.size === 0) {
      setTimeout(flush, 0);
    }
    queue.set(url, [...(queue.get(url) ?? []), resolve]);
  });

export const linkTitleQuery = (url: string | null) =>
  queryOptions({
    queryKey: ["link-title", url],
    queryFn: url === null ? skipToken : () => titleBatched(url),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: TITLE_GC_MS,
    retry: false,
  });
