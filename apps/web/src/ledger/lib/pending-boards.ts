import { redirect } from "@tanstack/react-router";
import { showsSampleData } from "@/ledger/api/ledger";

const PENDING_BOARDS = [
  "/chains",
  "/people",
  "/triggers",
  "/settings/people",
  "/settings/api-keys",
  "/settings/data",
] as const;

export const isPendingBoard = (href: string) => {
  const [path = ""] = href.split(/[?#]/);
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
