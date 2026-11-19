import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { desktop } from "@/lib/desktop/desktop";
import { hasStatus } from "@/lib/network/api";
import {
  beginGithubConnection,
  githubConnectionQuery,
} from "@/tasks/api/github-connection";

const linkError = (error: unknown) => {
  if (hasStatus(error, 400)) {
    return "Enter a GitHub branch or pull request URL.";
  }
  if (hasStatus(error, 403)) {
    return "Couldn’t verify that link. Check repository access and the URL.";
  }
  if (hasStatus(error, 409)) {
    return "The link changed. Close and try again.";
  }
  return "Couldn’t reach GitHub. Try again.";
};

export function TaskDevelopmentLink({
  error,
  onClose,
  onLink,
  pending,
}: {
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onLink: (url: string) => void;
  readonly pending: boolean;
}) {
  const connection = useQuery({
    ...githubConnectionQuery,
    enabled: desktop === null,
  });
  const connect = useMutation({
    mutationFn: beginGithubConnection,
    meta: INLINE_ERRORS,
  });
  const needsConnection =
    connection.data?.configured && connection.data.installations === 0;
  const form = useAppForm({
    defaultValues: { githubUrl: "" },
    onSubmit: ({ value }) => {
      if (!(pending || needsConnection) && value.githubUrl.trim()) {
        onLink(value.githubUrl.trim());
      }
    },
  });
  return (
    <ChatDialog
      description="Paste the URL of a GitHub branch or pull request."
      initialFocus={() => document.getElementById("githubUrl")}
      onClose={onClose}
      open
      pending={pending || connect.isPending}
      title="Link branch or pull request"
      width="picker"
    >
      {needsConnection ? (
        <div className="grid gap-3">
          <p className="text-ink-muted text-label">
            {connect.isError
              ? "Couldn’t connect GitHub. Try again."
              : "Connect GitHub to verify links from this workspace."}
          </p>
          <Button
            disabled={connect.isPending}
            onClick={() => connect.mutate()}
            size="mail"
            variant="brand"
          >
            Connect GitHub
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.AppField name="githubUrl">
            {(field) => (
              <field.TextField
                autoComplete="off"
                label="GitHub URL"
                placeholder="https://github.com/…"
              />
            )}
          </form.AppField>
          {error ? (
            <p className="text-ink-muted text-xs" role="alert">
              {linkError(error)}
            </p>
          ) : null}
          <button className="hidden" type="submit" />
          <form.Subscribe
            selector={(state) => state.values.githubUrl.trim().length > 0}
          >
            {(filled) => (
              <DialogFooter
                disabled={!filled}
                label="Link"
                onCancel={onClose}
                onConfirm={() => {
                  form.handleSubmit();
                }}
                pending={pending}
              />
            )}
          </form.Subscribe>
        </form>
      )}
    </ChatDialog>
  );
}
