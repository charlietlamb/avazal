import { useSuspenseQuery } from "@tanstack/react-query";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export const useManager = () =>
  useSuspenseQuery(sessionOptions()).data.role !== "member";
