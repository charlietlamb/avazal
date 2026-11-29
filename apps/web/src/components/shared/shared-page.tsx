import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useQuery } from "@tanstack/react-query";
import { LandingMark } from "@/components/landing/landing-mark";
import { isReadObject, isSharedCard } from "@/components/shared/shared-api";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedCardView } from "@/components/shared/shared-card-view";
import { SharedObjectPage } from "@/components/shared/shared-object-page";
import { SharedPageSkeleton } from "@/components/shared/shared-page-skeleton";
import { sharedQuery } from "@/components/shared/shared-queries";
import { SharedReadPage } from "@/components/shared/shared-read-page";

export function SharedPage({ id }: { readonly id: string }) {
  const shared = useQuery(sharedQuery(id));
  if (shared.isPending) {
    return <SharedPageSkeleton />;
  }
  if (shared.isError) {
    return (
      <SharedCardFrame
        actions={
          <button
            className={buttonVariants({ variant: "line" })}
            disabled={shared.isFetching}
            onClick={() => {
              shared.refetch().catch(() => undefined);
            }}
            type="button"
          >
            Try again
          </button>
        }
        body="Avazal didn't answer. Check your connection and try again."
        mark={<LandingMark className="size-7" />}
        title="Couldn't open this link"
      />
    );
  }
  if (isSharedCard(shared.data)) {
    return <SharedCardView card={shared.data} id={id} />;
  }
  if (isReadObject(shared.data)) {
    return <SharedReadPage id={id} object={shared.data} />;
  }
  return <SharedObjectPage id={id} object={shared.data} />;
}
