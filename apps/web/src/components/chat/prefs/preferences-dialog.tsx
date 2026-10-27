import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { type PreferencesPage, preferencesSearch } from "@/chat/chat-view";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { DIALOG_SURFACE } from "@/components/chat/delete-message-dialog";
import { AppearancePage } from "@/components/chat/prefs/appearance-page";
import { NotificationsPage } from "@/components/chat/prefs/notifications-page";
import { PreferencesNav } from "@/components/chat/prefs/preferences-nav";

export function PreferencesDialog({
  page,
}: {
  readonly page: PreferencesPage;
}) {
  const navigate = useNavigate();
  const { preferences, set } = useChatPreferences();
  const close = () => {
    navigate({ to: ".", search: preferencesSearch(null) }).catch(
      () => undefined
    );
  };
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
      open
    >
      <DialogContent
        className={cn(
          DIALOG_SURFACE,
          "flex h-205 max-h-svh flex-col gap-0 p-0 sm:max-w-235"
        )}
        showCloseButton={false}
      >
        <div className="flex h-13 shrink-0 items-center border-border border-b px-5">
          <DialogTitle className="flex-1 font-semibold text-ink text-title">
            Preferences
          </DialogTitle>
          <button
            aria-label="Close"
            className={`flex h-6.5 w-7 shrink-0 items-center justify-center rounded-sm text-base text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink ${FOCUS_RING}`}
            onClick={close}
            type="button"
          >
            ×
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <PreferencesNav page={page} />
          <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-7 py-5 [scrollbar-gutter:stable]">
            {page === "appearance" ? (
              <AppearancePage onChange={set} preferences={preferences} />
            ) : (
              <NotificationsPage onChange={set} preferences={preferences} />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
