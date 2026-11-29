import { useQuery } from "@tanstack/react-query";
import { type ChatView, gatedView } from "@/chat/view/chat-view";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const useShownView = (view: ChatView): ChatView =>
  gatedView(view, useQuery(workspaceFeaturesQuery).data);
