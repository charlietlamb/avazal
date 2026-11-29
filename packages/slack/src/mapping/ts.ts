const TS = /^(\d+)(?:\.(\d+))?$/;
const UNREAD_TS = /^0+\.0+$/;

export const isTs = (value: string): boolean => TS.test(value);

export const isUnreadTs = (value: string): boolean => UNREAD_TS.test(value);

export const tsToDate = (ts: string): Date => {
  const match = TS.exec(ts);
  if (match === null) {
    return new Date(Number.NaN);
  }
  const millis = (match[2] ?? "").padEnd(3, "0").slice(0, 3);
  return new Date(Number(match[1]) * 1000 + Number(millis));
};

const tsParts = (ts: string): readonly [number, number] => {
  const match = TS.exec(ts);
  return match === null
    ? [Number.NaN, Number.NaN]
    : [Number(match[1]), Number((match[2] ?? "").padEnd(6, "0").slice(0, 6))];
};

export const compareTs = (left: string, right: string): number => {
  const [leftSeconds, leftMicros] = tsParts(left);
  const [rightSeconds, rightMicros] = tsParts(right);
  return leftSeconds === rightSeconds
    ? leftMicros - rightMicros
    : leftSeconds - rightSeconds;
};

export const optionalTsDate = (ts: string | undefined): Date | null =>
  ts !== undefined && isTs(ts) ? tsToDate(ts) : null;

export const epochSecondsToDate = (seconds: number): Date =>
  new Date(seconds * 1000);

export const isValidDate = (date: Date): boolean =>
  !Number.isNaN(date.getTime());
