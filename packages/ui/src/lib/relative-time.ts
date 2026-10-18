import { formatDistanceStrict } from "date-fns";

const ABBREVIATED = /^(\d+)\s(\w)\w*$/;

export function shortAge(value: Date | string, now: Date) {
  const spelled = formatDistanceStrict(new Date(value), now);

  return spelled.replace(ABBREVIATED, "$1$2");
}
