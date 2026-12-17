import type { SamplingProfileStackTraces } from "bun:jsc";
import { isAbsolute, relative } from "node:path";

const UNKNOWN_LINE = 0xff_ff_ff_ff;
const MAX_HOT_SITES = 5;

export const summarizeStallProfile = (
  traces: SamplingProfileStackTraces["traces"],
  sourceRoot: string
) => {
  const sources = new Map<string, string | null>();
  const sites = new Map<string, number>();
  let unmappedSamples = 0;

  const sourceId = (url: string) => {
    if (!sources.has(url)) {
      const path = isAbsolute(url) ? relative(sourceRoot, url) : "";
      const isRepositorySource =
        path.startsWith("apps/") || path.startsWith("packages/");
      sources.set(
        url,
        isRepositorySource
          ? Bun.CryptoHasher.hash("sha256", path, "hex").slice(0, 12)
          : null
      );
    }
    return sources.get(url);
  };

  for (const { frames } of traces) {
    let site: string | undefined;
    for (const { sourceURL, line } of frames) {
      if (
        sourceURL === undefined ||
        !Number.isInteger(line) ||
        line <= 0 ||
        line >= UNKNOWN_LINE
      ) {
        continue;
      }
      const id = sourceId(sourceURL);
      if (id) {
        site = `${id}:${line}`;
        break;
      }
    }
    if (site === undefined) {
      unmappedSamples += 1;
    } else {
      sites.set(site, (sites.get(site) ?? 0) + 1);
    }
  }

  return {
    samples: traces.length,
    unmappedSamples,
    hotSites: [...sites]
      .sort(([, a], [, b]) => b - a)
      .slice(0, MAX_HOT_SITES)
      .map(([site, count]) => ({ site, samples: count })),
  };
};
