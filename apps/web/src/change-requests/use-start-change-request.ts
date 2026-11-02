import { useMutation } from "@tanstack/react-query";
import { startChangeRequest } from "@/change-requests/change-requests-api";
import { rememberChangeRequest } from "@/change-requests/recent-change-requests";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const useStartChangeRequest = () =>
  useMutation({
    mutationFn: startChangeRequest,
    meta: INLINE_ERRORS,
    onSuccess: (started, prompt) =>
      rememberChangeRequest(started, prompt, new Date()),
  });
