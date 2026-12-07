import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import {
  connectSourceMutation,
  sourceCatalogOptions,
} from "@/ledger/queries/source-queries";

type ConnectInput = ServerInput<"sources.connect">;

export function useConnect() {
  return useMutation({
    ...connectSourceMutation(),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (_error, { kind }: ConnectInput) =>
      toast.error({
        id: "source-connect",
        title: `Couldn’t open ${SOURCE_KIND_LABEL[kind]}`,
      }),
  });
}

export function useConnectable(kind: ConnectInput["kind"]) {
  const { data: session } = useQuery(sessionOptions());
  const { data: catalog } = useQuery(sourceCatalogOptions());
  return (
    session !== undefined &&
    session.role !== "member" &&
    (catalog?.items.some((entry) => entry.kind === kind && entry.available) ??
      false)
  );
}
