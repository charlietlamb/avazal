import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  type ComponentProps,
  createContext,
  type FocusEvent,
  type MouseEvent,
  use,
} from "react";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { prefetchTarget } from "@/mail/mail-prefetch";

const EXACT_MATCH = { explicitUndefined: true } as const;

export const MailHomeContext = createContext<"." | "/">(".");

export function MailLink({
  go,
  onFocus,
  onMouseEnter,
  ...props
}: { readonly go: MailTarget } & Omit<ComponentProps<"a">, "href">) {
  const home = use(MailHomeContext);
  const queryClient = useQueryClient();
  const search = home === "." ? patchSearch(go) : patchSearch(go)({});
  const prefetch = () => prefetchTarget(queryClient, go);
  return (
    <Link
      activeOptions={EXACT_MATCH}
      onFocus={(event: FocusEvent<HTMLAnchorElement>) => {
        prefetch();
        onFocus?.(event);
      }}
      onMouseEnter={(event: MouseEvent<HTMLAnchorElement>) => {
        prefetch();
        onMouseEnter?.(event);
      }}
      search={search}
      to={home}
      {...props}
    />
  );
}
