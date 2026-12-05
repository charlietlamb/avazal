import { redirect } from "@tanstack/react-router";
import { showsSampleData } from "@/ledger/api/ledger";

const PENDING_BOARDS = [
  "/people",
  "/sources",
  "/triggers",
  "/settings/people",
  "/settings/api-keys",
  "/settings/data",
] as const;

const QUERY_OR_HASH = /[?#]/;

export const isPendingBoard = (href: string) => {
  const [path = ""] = href.split(QUERY_OR_HASH);
  return PENDING_BOARDS.some(
    (board) => path === board || path.startsWith(`${board}/`)
  );
};

export const boardAvailable = (href: string) =>
  showsSampleData || !isPendingBoard(href);

export const leavePendingBoard = (pathname: string) => {
  if (!boardAvailable(pathname)) {
    throw redirect({ to: "/", replace: true });
  }
};
