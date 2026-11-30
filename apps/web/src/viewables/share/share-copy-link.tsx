import { Button } from "@avazal/ui/components/buttons/button";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import { CheckIcon, LinkIcon } from "@phosphor-icons/react";

export function ShareCopyLink({ link }: { readonly link: string }) {
  const { copied, copy } = useCopy();
  const Icon = copied ? CheckIcon : LinkIcon;
  return (
    <Button
      className="w-full"
      data-share-copy=""
      onClick={() => copy(link)}
      size="sm"
      variant="line"
    >
      <Icon weight="bold" />
      {copied ? "Copied" : "Copy link"}
    </Button>
  );
}
