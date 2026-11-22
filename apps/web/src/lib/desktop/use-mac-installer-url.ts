import { useQuery } from "@tanstack/react-query";
import {
  DEFAULT_MAC_ARCH,
  detectMacArch,
  installerUrl,
} from "@/lib/desktop/desktop-download";

export const useMacInstallerUrl = () => {
  const { data = DEFAULT_MAC_ARCH } = useQuery({
    queryKey: ["mac-arch"],
    queryFn: detectMacArch,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return installerUrl(data);
};
