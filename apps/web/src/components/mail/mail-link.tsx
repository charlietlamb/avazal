import { Link } from "@tanstack/react-router";
import { type ComponentProps, createContext, use } from "react";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";

export const MailHomeContext = createContext<"." | "/inbox">(".");

export function MailLink({
  go,
  ...props
}: { readonly go: MailTarget } & Omit<ComponentProps<"a">, "href">) {
  const home = use(MailHomeContext);
  const search = home === "." ? patchSearch(go) : patchSearch(go)({});
  return <Link search={search} to={home} {...props} />;
}
