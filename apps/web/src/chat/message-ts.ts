const TS = /^(\d+)\.(\d+)$/;

export const tsToDate = (ts: string): Date | null => {
  const match = TS.exec(ts);
  return match === null ? null : new Date(Number(match[1]) * 1000);
};
