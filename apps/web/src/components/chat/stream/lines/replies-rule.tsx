import { Divider } from "@avazal/ui/components/divider/divider";
import { plural } from "@avazal/ui/lib/text/plural";

export function RepliesRule({ count }: { readonly count: number }) {
  return (
    <Divider className="h-7.5 px-4 pt-2.5 pb-1">
      <Divider.Label className="shrink">
        {plural(count, "reply", "replies")}
      </Divider.Label>
      <Divider.Rule className="bg-border-subtle" />
    </Divider>
  );
}
