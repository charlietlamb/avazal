import { useMutation } from "@tanstack/react-query";
import type { NewSource } from "@/ledger/api/contract/source";
import { useCreateSource } from "@/ledger/features/sources/use-create-source";
import { startGitHub } from "@/ledger/queries/github-queries";
import { startSlack } from "@/ledger/queries/slack-queries";

const INSTALLS = {
  github: () => startGitHub(),
  slack: startSlack,
};

type InstallKind = keyof typeof INSTALLS;

const installs = (kind: NewSource["kind"]): kind is InstallKind =>
  kind in INSTALLS;

export function useConnectSource() {
  const create = useCreateSource();
  const install = useMutation({
    mutationFn: (kind: InstallKind) => INSTALLS[kind](),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  return {
    connect: (source: NewSource) =>
      installs(source.kind)
        ? install.mutate(source.kind)
        : create.mutate(source),
    installFailed: install.isError,
    isPending: create.isPending || install.isPending,
  };
}
