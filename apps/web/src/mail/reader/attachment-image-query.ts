import { queryOptions, skipToken } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { fetchReceived } from "@/mail/api/attachments-api";

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const attachmentImageQuery = (messageId: string | null, index: number) =>
  queryOptions({
    queryKey: ["attachment-image", messageId, index],
    queryFn:
      messageId === null
        ? skipToken
        : async () => dataUrl(await fetchReceived(messageId, index)),
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
