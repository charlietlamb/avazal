import { Avatar } from "@avazal/ui/components/avatar";
import { type ReactNode, useState } from "react";

const FAVICON_SIZE = 64;

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
};

export function LinkFavicon({
  fallback,
  url,
}: {
  readonly fallback: ReactNode;
  readonly url: string;
}) {
  const [failed, setFailed] = useState(false);
  const host = hostOf(url);
  if (host === null || failed) {
    return fallback;
  }
  return (
    <Avatar className="size-3.5 shrink-0 rounded-xs after:hidden" size={16}>
      <Avatar.Image
        alt=""
        className="object-contain"
        onLoadingStatusChange={(status) => setFailed(status === "error")}
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${FAVICON_SIZE}`}
      />
    </Avatar>
  );
}
