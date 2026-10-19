import { cn } from "@avazal/ui/lib/utils";
import type { EmailSurface } from "@/mail/email-html";
import { useEmailFrame } from "@/mail/use-email-frame";

const PAPER_MIN_WIDTH = 640;
const PAPER_PADDING = 24;
const SANDBOX = "allow-same-origin allow-popups allow-popups-to-escape-sandbox";

export function EmailFrame({
  srcDoc,
  surface,
  title,
}: {
  readonly srcDoc: string;
  readonly surface: EmailSurface;
  readonly title: string;
}) {
  const { ref, size } = useEmailFrame(srcDoc);
  const framed = surface !== "app";
  return (
    <div
      className={cn(
        "w-full",
        framed && "mx-auto overflow-hidden rounded-lg",
        surface === "paper" && "bg-white p-6 ring-1 ring-border"
      )}
      data-surface={surface}
      data-testid="email-frame"
      style={
        framed
          ? {
              maxWidth:
                Math.max(PAPER_MIN_WIDTH, size.naturalWidth) +
                (surface === "paper" ? PAPER_PADDING * 2 : 0),
            }
          : undefined
      }
    >
      <iframe
        className="block w-full border-0"
        ref={ref}
        sandbox={SANDBOX}
        srcDoc={srcDoc}
        style={{
          height: size.height,
          colorScheme: surface === "native" ? "dark" : "light",
        }}
        title={title}
      />
    </div>
  );
}
