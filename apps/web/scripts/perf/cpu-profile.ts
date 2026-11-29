import type { CDPSession, Page } from "@playwright/test";

const PROFILE_TOP = 20;
const CALLERS_FOR_TOP = 5;
const CALLER_STACKS = 3;
const CALLER_DEPTH = 8;

export const startProfile = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
  await cdp.send("Profiler.start");
  return cdp;
};

const IGNORED_FRAMES = new Set(["(idle)", "(program)", "(garbage collector)"]);

export const stopProfile = async (cdp: CDPSession) => {
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.detach();
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const self = new Map<string, number>();
  const deltas = profile.timeDeltas ?? [];
  for (const [index, id] of (profile.samples ?? []).entries()) {
    const frame = nodes.get(id)?.callFrame;
    if (frame === undefined) {
      continue;
    }
    const file = frame.url.split("/").pop() ?? "";
    const key = `${frame.functionName || "(anonymous)"} ${file}:${frame.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (deltas[index] ?? 0) / 1000);
  }
  const parents = new Map<number, number>();
  for (const node of profile.nodes) {
    for (const child of node.children ?? []) {
      parents.set(child, node.id);
    }
  }
  const label = (id: number) => {
    const frame = nodes.get(id)?.callFrame;
    return frame === undefined
      ? "?"
      : `${frame.functionName || "(anonymous)"} ${frame.url.split("/").pop() ?? ""}:${frame.lineNumber + 1}`;
  };
  const stack = (id: number) => {
    const frames: string[] = [];
    let at = parents.get(id);
    while (at !== undefined && frames.length < CALLER_DEPTH) {
      const name = label(at);
      if (!name.startsWith("(root)")) {
        frames.push(name.split(" ")[0] ?? name);
      }
      at = parents.get(at);
    }
    return frames.join(" < ");
  };
  const callers = new Map<string, Map<string, number>>();
  for (const [index, id] of (profile.samples ?? []).entries()) {
    const key = label(id);
    const byStack = callers.get(key) ?? new Map<string, number>();
    const path = stack(id);
    byStack.set(path, (byStack.get(path) ?? 0) + (deltas[index] ?? 0) / 1000);
    callers.set(key, byStack);
  }
  const top = [...self]
    .filter(([key]) => !IGNORED_FRAMES.has(key.split(" ")[0] ?? ""))
    .sort((left, right) => right[1] - left[1])
    .slice(0, PROFILE_TOP);
  return top.flatMap(([key, ms], rank) => [
    `${ms.toFixed(1)} ms ${key}`,
    ...(rank < CALLERS_FOR_TOP
      ? [...(callers.get(key) ?? new Map<string, number>())]
          .sort((left, right) => right[1] - left[1])
          .slice(0, CALLER_STACKS)
          .map(([path, pathMs]) => `    ${pathMs.toFixed(1)} ms ← ${path}`)
      : []),
  ]);
};
