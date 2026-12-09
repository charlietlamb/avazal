import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { startGmail } from "@/ledger/features/sources/gmail-return";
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
    onSuccess: ({ url }, { kind }: ConnectInput) => {
      if (kind === "gmail") {
        startGmail();
      }
      window.location.assign(url);
    },
    onError: (_error, { kind }: ConnectInput) =>
      toast.error({
        id: "source-connect",
        title: `Couldn’t open ${SOURCE_KIND_LABEL[kind]}`,
      }),
  });
}

export const connectsViaOauth = (
  catalog: ServerOutput<"sources.catalog"> | undefined,
  kind: ConnectInput["kind"]
) =>
  catalog?.items.some(
    (entry) => entry.kind === kind && entry.connects.includes("oauth")
  ) ?? false;

export type PersonalKind = "gmail" | "slack";

export const isPersonal = (kind: string): kind is PersonalKind =>
  kind === "gmail" || kind === "slack";

export function useConnectable(kind: ConnectInput["kind"]) {
  const { data: session } = useQuery(sessionOptions());
  const { data: catalog } = useQuery(sourceCatalogOptions());
  return (
    session !== undefined &&
    (isPersonal(kind) || session.role !== "member") &&
    connectsViaOauth(catalog, kind)
  );
}
