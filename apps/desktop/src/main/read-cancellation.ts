const reads = new Map<string, AbortController>();
const READ_LIFETIME_MS = 35_000;

export const readController = (id: string) => {
  const existing = reads.get(id);
  if (existing) {
    return existing;
  }
  const controller = new AbortController();
  reads.set(id, controller);
  setTimeout(() => reads.delete(id), READ_LIFETIME_MS).unref();
  return controller;
};

export const cancelRead = (id: string) => readController(id).abort();
