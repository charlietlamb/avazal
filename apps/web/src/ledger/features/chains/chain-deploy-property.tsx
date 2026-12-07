import { cn } from "@avazal/ui/lib/utils";
import type { ChainDeploy } from "@/ledger/features/chains/chain-deploy";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyLink } from "@/ledger/features/chains/chain-property-link";

export function ChainDeployProperty({
  deploy,
}: {
  readonly deploy: ChainDeploy;
}) {
  const production = deploy.tier === "Production";
  const value = (
    <>
      <span className="flex size-3.5 shrink-0 items-center justify-center">
        <span
          className={cn(
            "size-1.5 rounded-full",
            production ? "bg-success" : "bg-icon"
          )}
        />
      </span>
      <span className={cn("truncate", production && "font-medium")}>
        {deploy.tier}
      </span>
      {deploy.targets > 1 && (
        <span className="shrink-0 text-ink-subtle">{`${deploy.targets} apps`}</span>
      )}
    </>
  );
  return (
    <ChainProperty label="Deployed">
      {deploy.url ? (
        <ChainPropertyLink href={deploy.url}>{value}</ChainPropertyLink>
      ) : (
        <div className="flex h-7 min-w-0 items-center gap-2 text-ink text-label/4.5">
          {value}
        </div>
      )}
    </ChainProperty>
  );
}
