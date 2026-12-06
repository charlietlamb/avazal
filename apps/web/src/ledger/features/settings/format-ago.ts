import { ageOf } from "@/ledger/lib/age";

export const formatAgo = (iso: string | undefined): string => {
  if (iso === undefined) {
    return "Never used";
  }
  const age = ageOf(iso);
  return age === undefined ? "Just now" : `${age} ago`;
};
