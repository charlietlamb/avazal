import { SetListItemArchived } from "@avazal/schema/desktop/slack/slack-list-requests";
import { askSlack } from "@/lib/desktop/ask-slack";
import { desktop } from "@/lib/desktop/desktop";

export const setSlackArchived = async (
  archive: ConstructorParameters<typeof SetListItemArchived>[0]
) => {
  const call = desktop?.call;
  if (call !== undefined) {
    await askSlack(call, new SetListItemArchived(archive));
  }
};
