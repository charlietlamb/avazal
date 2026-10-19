import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";

export function MailLink({
  go,
  ...props
}: { readonly go: MailTarget } & Omit<ComponentProps<"a">, "href">) {
  return <Link search={patchSearch(go)} to="." {...props} />;
}
