export const SEQUENCE_TIMEOUT_MS = 1000;

let pending: { readonly prefix: string; readonly until: number } | undefined;
let seen:
  | { readonly event: Event; readonly prefix: string | undefined }
  | undefined;

export const prefixFor = (event: Event, now = Date.now()) => {
  if (seen?.event !== event) {
    seen = {
      event,
      prefix:
        pending !== undefined && pending.until > now
          ? pending.prefix
          : undefined,
    };
    pending = undefined;
  }
  return seen.prefix;
};

export const awaitSecondKey = (prefix: string, now = Date.now()) => {
  pending = { prefix, until: now + SEQUENCE_TIMEOUT_MS };
};
