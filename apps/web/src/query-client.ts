import { focusManager } from "@tanstack/react-query";
import { chatErrorRule } from "@/chat/chat-error-rule";
import { presentToast, toastAppError } from "@/errors/show-error-toast";
import {
  subscribeUserPresence,
  userPresent,
} from "@/lib/desktop/user-presence";
import { watchDevice } from "@/lib/network/connectivity";
import { makeQueryClient } from "@/lib/network/make-query-client";
import { featureErrorRule } from "@/workspace-features/feature-error-rule";

focusManager.setEventListener((setFocused) =>
  typeof window === "undefined"
    ? undefined
    : subscribeUserPresence(() => setFocused(userPresent()))
);

if (typeof window !== "undefined") {
  watchDevice(window);
}

export const queryClient = makeQueryClient({
  rules: [chatErrorRule, featureErrorRule],
  toasts: { appError: toastAppError, present: presentToast },
});
