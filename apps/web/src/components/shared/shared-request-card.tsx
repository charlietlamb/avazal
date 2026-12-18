import { Button } from "@avazal/ui/components/buttons/button";
import { CheckIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedMarkTile } from "@/components/shared/shared-mark-tile";
import { useResourceAccessRequest } from "@/components/shared/use-resource-access-request";

export function SharedRequestCard({
  body,
  source,
  title,
}: {
  readonly body: string;
  readonly source: string;
  readonly title: string;
}) {
  const { pending, sent, submit, submitting } =
    useResourceAccessRequest(source);
  return (
    <SharedCardFrame
      actions={
        sent ? undefined : (
          <Button disabled={pending} onClick={submit} type="button">
            {submitting ? "Sending…" : "Request access"}
          </Button>
        )
      }
      body={
        sent
          ? "You’ll be able to open this link if the owner shares it with you."
          : body
      }
      mark={
        <SharedMarkTile>
          {sent ? <CheckIcon /> : <LockSimpleIcon />}
        </SharedMarkTile>
      }
      title={sent ? "Request sent" : title}
    />
  );
}
