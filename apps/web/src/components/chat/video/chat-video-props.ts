import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { VideoFailure } from "@/chat/media/video/video-failure";

export interface ChatVideoProps {
  readonly autoPlay: boolean;
  readonly file: ChatFile;
  readonly onFailure: (failure: VideoFailure, at: number) => void;
  readonly poster: string | null;
  readonly resumeAt: number;
  readonly src: string;
}
