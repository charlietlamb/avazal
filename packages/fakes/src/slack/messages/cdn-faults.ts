import type { FakeFile } from "../workspace/workspace-state";

export interface CdnFaults {
  failRate: number;
  jitterMs: number;
  readonly next: number[];
  rateLimitRate: number;
}

export interface FakeCdnFaults {
  readonly failRate?: number;
  readonly jitterMs?: number;
  readonly next?: readonly number[];
  readonly rateLimitRate?: number;
}

export interface FakePacing {
  readonly intervalMs: number;
  readonly lastCallAt: number[];
}

export const makeCdnFaults = (): CdnFaults => ({
  failRate: 0,
  jitterMs: 0,
  next: [],
  rateLimitRate: 0,
});

export const configureCdn = (faults: CdnFaults, input: FakeCdnFaults) => {
  faults.failRate = input.failRate ?? 0;
  faults.jitterMs = input.jitterMs ?? 0;
  faults.rateLimitRate = input.rateLimitRate ?? 0;
  faults.next.splice(0, faults.next.length, ...(input.next ?? []));
};

const rolled = (faults: CdnFaults): number | undefined => {
  const roll = Math.random();
  if (roll < faults.rateLimitRate) {
    return 429;
  }
  if (roll < faults.rateLimitRate + faults.failRate) {
    return 503;
  }
  return;
};

export const cdnFault = (faults: CdnFaults) =>
  faults.next.shift() ?? rolled(faults);

export const cdnDelay = (faults: CdnFaults, baseMs: number) =>
  baseMs + Math.round(Math.random() * faults.jitterMs);

export const faultResponse = (status: number) =>
  new Response(status === 429 ? "rate limited" : "service unavailable", {
    status,
    headers: status === 429 ? { "retry-after": "1" } : {},
  });

const urlVersionOf = (file: FakeFile | undefined) => file?.urlVersion ?? 0;

export const versionedUrl = (url: string, file: FakeFile) =>
  urlVersionOf(file) === 0 ? url : `${url}?v=${urlVersionOf(file)}`;

export const expiredRequest = (file: FakeFile | undefined, url: URL) =>
  file !== undefined &&
  Number(url.searchParams.get("v") ?? 0) !== urlVersionOf(file);

export const signInPage = (origin: string) =>
  Response.redirect(`${origin}/signin`, 302);

export const signInHtml = () =>
  new Response("<!doctype html><title>Sign in to Slack</title>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

export const pacedOut = (
  pacing: Map<string, FakePacing>,
  method: string,
  now: number
) => {
  const pace = pacing.get(method);
  if (pace === undefined) {
    return false;
  }
  const last = pace.lastCallAt[0];
  if (last !== undefined && now - last < pace.intervalMs) {
    return true;
  }
  pace.lastCallAt.splice(0, 1, now);
  return false;
};
