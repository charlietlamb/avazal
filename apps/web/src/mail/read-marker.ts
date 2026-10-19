export type OpenIntent = "explicit" | "skim";

export interface ReadSession {
  readonly held: boolean;
  readonly intent: OpenIntent;
  readonly threadId: string | null;
}

const DEFAULT_READ_DWELL_MS = 800;

export const NO_SESSION: ReadSession = {
  threadId: null,
  intent: "skim",
  held: false,
};

export const readDwellMs = (configured: string | undefined) => {
  const millis = Number(configured);
  return configured?.trim() && Number.isFinite(millis) && millis >= 0
    ? millis
    : DEFAULT_READ_DWELL_MS;
};

export const openedSession = (
  stored: ReadSession,
  openThreadId: string | null
): ReadSession =>
  stored.threadId === openThreadId
    ? stored
    : { ...NO_SESSION, threadId: openThreadId };

export const readDelay = (
  session: ReadSession,
  unread: boolean,
  dwellMs: number
): number | null => {
  if (session.threadId === null || session.held || !unread) {
    return null;
  }
  return session.intent === "explicit" ? 0 : dwellMs;
};
