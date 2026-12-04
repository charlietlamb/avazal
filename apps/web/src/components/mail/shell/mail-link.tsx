import type { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { Link } from "@tanstack/react-router";
import { type ComponentProps, createContext, use } from "react";
import { type MailTarget, patchSearch } from "@/mail/state/mail-navigation";

const EXACT_MATCH = { explicitUndefined: true } as const;

export const MailHomeContext = createContext<"." | typeof WORKSPACE_PATHS.home>(
  "."
);

export function MailLink({
  go,
  ...props
}: { readonly go: MailTarget } & Omit<ComponentProps<"a">, "href">) {
  const home = use(MailHomeContext);
  const search = home === "." ? patchSearch(go) : patchSearch(go)({});
  return (
    <Link activeOptions={EXACT_MATCH} search={search} to={home} {...props} />
  );
}
