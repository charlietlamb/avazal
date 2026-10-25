const TS = /^(\d+)(?:\.(\d+))?$/;

export const isTs = (value: string): boolean => TS.test(value);

export const tsToDate = (ts: string): Date => {
  const match = TS.exec(ts);
  if (match === null) {
    return new Date(Number.NaN);
  }
  const millis = (match[2] ?? "").padEnd(3, "0").slice(0, 3);
  return new Date(Number(match[1]) * 1000 + Number(millis));
};

export const optionalTsDate = (ts: string | undefined): Date | null =>
  ts !== undefined && isTs(ts) ? tsToDate(ts) : null;

export const epochSecondsToDate = (seconds: number): Date =>
  new Date(seconds * 1000);
