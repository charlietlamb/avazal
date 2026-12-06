import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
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
  const inFlight = useRef(false);
  const settle = {
    onError: () => {
      inFlight.current = false;
    },
  };
  return {
    connect: (source: NewSource) => {
      if (inFlight.current) {
        return;
      }
      inFlight.current = true;
      if (installs(source.kind)) {
        install.mutate(source.kind, settle);
      } else {
        create.mutate(source, settle);
      }
    },
    failed: create.isError || install.isError,
    isPending: create.isPending || install.isPending || install.isSuccess,
  };
}
