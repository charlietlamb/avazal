import { webUrl } from "@/ledger/lib/web-url";

export const leaveTo = ({ url }: { readonly url: string }) => {
  const target = webUrl(new URL(url, window.location.href).href);
  if (target === undefined) {
    throw new Error("Refused a redirect that is not a web address");
  }
  window.location.assign(target);
};
