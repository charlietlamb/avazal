import { Notice } from "@avazal/ui/components/notice";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { ApiError } from "@/lib/api";

const LINK = buttonVariants({ variant: "hairline-chip", size: "compact-lg" });

const denied = (error: unknown) =>
  error instanceof ApiError && (error.status === 403 || error.status === 404);

export function CanvasUnavailable({
  error,
  name,
  onRetry,
  retrying,
  url,
}: {
  readonly error: unknown;
  readonly name: string;
  readonly onRetry: () => void;
  readonly retrying: boolean;
  readonly url: string | null;
}) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <Notice variant="failure">
        <Notice.Icon />
        <Notice.Body>
          <Notice.Title>
            {denied(error)
              ? "This canvas isn't available to your Slack account"
              : `Couldn't load ${name}`}
          </Notice.Title>
          <Notice.Text>
            {denied(error)
              ? "Slack didn't let Avazal open it with your account. Your unsaved edits stay in this tab."
              : "Avazal didn't answer. It will keep trying, and your unsaved edits stay in this tab."}
          </Notice.Text>
        </Notice.Body>
        <Notice.Action disabled={retrying} onClick={onRetry}>
          Try again
        </Notice.Action>
        {url ? (
          <a
            className={LINK}
            href={url}
            rel="noreferrer noopener"
            target="_blank"
          >
            Open in Slack
          </a>
        ) : null}
      </Notice>
    </div>
  );
}
