import { useCopy } from "@avazal/ui/hooks/use-copy";
import { CheckIcon, LinkIcon } from "@phosphor-icons/react";
import { webLink } from "@/lib/desktop/web-link";

export function useCopyLink() {
  const { copied, copy } = useCopy();
  return {
    copied,
    copyLink: (path: string) => webLink(path).then(copy),
    CopyIcon: copied ? CheckIcon : LinkIcon,
  };
}
