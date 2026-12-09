import type { MemberProfile } from "@avazal/schema/chat/api/read";
import {
  SetTimeZone,
  type TimeZoneSetting,
} from "@avazal/schema/desktop/slack/slack-personal-requests";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { timeZoneQuery } from "@/chat/channels/slack-query";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { chatKeys } from "@/chat/data/chat-keys";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { profileQuery } from "@/chat/directory/directory-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { askSlack } from "@/lib/desktop/ask-slack";
import { DesktopRequired } from "@/lib/desktop/desktop-required";

const requireSession = (session: SlackSession | null) => {
  if (session === null) {
    throw new DesktopRequired({
      message: "Time zones change through the desktop app",
    });
  }
  return session;
};

export const sameSetting = (first: TimeZoneSetting, second: TimeZoneSetting) =>
  first.automatic === second.automatic && first.timeZone === second.timeZone;

export function useTimeZone(timeZone: string | null) {
  const session = useSlackSession();
  const queryClient = useQueryClient();
  const backend = useDirectoryBackend();
  const { me, workspaceId } = useChatDirectory();
  const zone = timeZoneQuery(session);
  const read = useQuery({ ...zone, refetchOnMount: "always" });
  const profileKey = profileQuery(backend, workspaceId, me).queryKey;
  const patch = (next: TimeZoneSetting) => {
    queryClient.setQueryData(zone.queryKey, next);
    queryClient.setQueryData<MemberProfile>(
      profileKey,
      (profile) =>
        profile && {
          ...profile,
          member: { ...profile.member, timeZone: next.timeZone },
        }
    );
  };
  const save = useMutation({
    ...optimisticMutation<TimeZoneSetting, TimeZoneSetting>(queryClient, {
      scope: () => [zone.queryKey, profileKey],
      patch,
      run: (next) => {
        const { call, workspaceId: target } = requireSession(session);
        return askSlack(
          call,
          new SetTimeZone({ workspaceId: target, ...next })
        );
      },
      settle: () =>
        queryClient.invalidateQueries({
          queryKey: chatKeys.directory(workspaceId),
        }),
    }),
    meta: INLINE_ERRORS,
    retry: false,
    onSuccess: patch,
  });
  const current =
    timeZone === null
      ? null
      : { automatic: read.data?.automatic ?? false, timeZone };
  return { current, editable: session !== null && current !== null, save };
}
