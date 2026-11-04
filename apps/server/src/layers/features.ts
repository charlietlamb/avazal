import { Layer } from "effect";
import { ChatLive } from "./chat";
import { DocumentsFeatureLive } from "./documents";
import { MailLive } from "./mail";
import { RefsLive } from "./refs";

export const FeaturesLive = RefsLive.pipe(
  Layer.provideMerge(Layer.mergeAll(MailLive, DocumentsFeatureLive)),
  Layer.provideMerge(ChatLive)
);
