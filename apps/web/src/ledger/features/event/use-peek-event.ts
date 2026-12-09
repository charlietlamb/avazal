import { useNavigate, useSearch } from "@tanstack/react-router";

export function usePeekEvent() {
  const { open: openId } = useSearch({ strict: false });
  const navigate = useNavigate();
  const open = (id: string | undefined) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, open: id }),
      replace: openId !== undefined,
    });
  return { open, openId };
}
