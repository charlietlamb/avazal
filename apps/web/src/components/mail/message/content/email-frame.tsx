import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties } from "react";
import type { EmailSurface } from "@/mail/email/email-surface";
import {
  PAPER_MIN_WIDTH,
  PAPER_PADDING,
  useEmailFrame,
} from "@/mail/email/use-email-frame";

const SANDBOX = "allow-same-origin allow-popups allow-popups-to-escape-sandbox";

const HIDDEN: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  height: 0,
  visibility: "hidden",
};

export type FrameReserve =
  | { readonly kind: "estimate"; readonly height: number }
  | { readonly kind: "collapse" };

export function EmailFrame({
  reserve,
  srcDoc,
  surface,
  title,
  version,
}: {
  readonly reserve: FrameReserve;
  readonly srcDoc: string;
  readonly surface: EmailSurface;
  readonly title: string;
  readonly version: string;
}) {
  const framed = surface !== "app";
  const padding = surface === "paper" ? PAPER_PADDING : 0;
  const minWidth = surface === "paper" ? PAPER_MIN_WIDTH : null;
  const { host, shown, documents, measuring, frameRef } = useEmailFrame({
    framed,
    minWidth,
    padding,
    srcDoc,
    version,
  });
  const colorScheme = surface === "native" ? "dark" : "light";
  const waiting = shown === null;
  return (
    <div
      aria-busy={measuring || undefined}
      className={cn(
        "relative w-full",
        framed && "mx-auto overflow-hidden rounded-lg",
        surface === "paper" &&
          !waiting &&
          "bg-white p-6 ring-1 ring-border dark:brightness-92"
      )}
      data-measuring={waiting ? reserve.kind : undefined}
      data-surface={surface}
      data-testid="email-frame"
      ref={host}
      style={{
        maxWidth:
          framed && minWidth !== null
            ? Math.max(minWidth, shown?.size.naturalWidth ?? 0) + padding * 2
            : undefined,
        height:
          waiting && reserve.kind === "estimate" ? reserve.height : undefined,
      }}
    >
      {waiting && reserve.kind === "estimate" ? (
        <div className="skeleton-block absolute inset-0 rounded-lg" />
      ) : null}
      {documents.map((document) => {
        const revealed = shown?.version === document.version;
        return (
          <iframe
            className="block w-full border-0"
            key={document.version}
            ref={frameRef(document.version, document.srcDoc)}
            sandbox={SANDBOX}
            srcDoc={document.srcDoc}
            style={
              revealed && shown
                ? {
                    height: shown.size.height,
                    colorScheme,
                    ...(shown.size.zoom === 1
                      ? {}
                      : {
                          width: shown.size.layoutWidth,
                          zoom: shown.size.zoom,
                        }),
                  }
                : { ...HIDDEN, colorScheme }
            }
            title={title}
          />
        );
      })}
    </div>
  );
}
