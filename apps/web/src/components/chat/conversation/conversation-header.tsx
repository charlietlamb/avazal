import type { ConversationKind } from "@avazal/schema/chat/chat";
import type { ComponentType } from "react";
import { ChannelHeader } from "@/components/chat/headers/channel-header";
import { DmHeader } from "@/components/chat/headers/dm-header";
import { GroupDmHeader } from "@/components/chat/headers/group-dm-header";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";
import { SelfDmHeader } from "@/components/chat/headers/self-dm-header";

export const CONVERSATION_HEADER: Record<
  ConversationKind,
  ComponentType<ConversationHeaderProps>
> = {
  channel: ChannelHeader,
  dm: DmHeader,
  group: GroupDmHeader,
  private: ChannelHeader,
  self: SelfDmHeader,
};
