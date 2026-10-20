import type { Page } from "@playwright/test";

const ROUNDS = 7;
const REFERENCE_WORKLOAD_MS = 5.4;
const MAX_SLOWDOWN = 6;

const workloadMs = (page: Page) =>
  page.evaluate(() => {
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;left:-10000px;top:0;width:600px";
    document.body.append(host);
    const start = performance.now();
    const rows = Array.from({ length: 4000 }, (_, index) => ({
      id: `thread_${index}`,
      subject: `Subject ${(index * 7919) % 4000}`,
      at: (index * 104_729) % 1_000_000,
    }));
    const sorted = rows.toSorted((a, b) => a.at - b.at);
    const html = sorted
      .slice(0, 400)
      .map(
        (row) =>
          `<div data-id="${row.id}" style="display:flex;gap:8px;padding:4px"><span>${row.subject}</span><time>${row.at}</time></div>`
      )
      .join("");
    host.innerHTML = html;
    const height = host.getBoundingClientRect().height;
    const elapsed = performance.now() - start;
    host.remove();
    return height > 0 ? elapsed : Number.POSITIVE_INFINITY;
  });

export const machineSlowdown = async (page: Page) => {
  const samples: number[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    samples.push(await workloadMs(page));
  }
  const sorted = samples.toSorted((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length / 2)] ?? 0;
  return {
    workloadMs: typical,
    slowdown: Math.min(
      MAX_SLOWDOWN,
      Math.max(1, typical / REFERENCE_WORKLOAD_MS)
    ),
  };
};
