import { Layer } from "effect";
import { CalendarLive } from "./calendar";
import { ChatLive } from "./chat";
import { DocumentsFeatureLive } from "./documents";
import { LinearLive } from "./linear";
import { MailLive } from "./mail";
import { RefsLive } from "./refs";

export const FeaturesLive = RefsLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(MailLive, CalendarLive, DocumentsFeatureLive)
  ),
  Layer.provideMerge(ChatLive),
  Layer.provideMerge(LinearLive)
);
