import { dan, ines, sarah, YOU } from "@/components/landing/demo/demo-people";

export const REPLY = {
  mention: ines,
  text: "the ridge photo is in the canvas.",
};
export const ROOT = {
  person: ines,
  time: "10:41 AM",
  text: "Let’s use the ridge photo for the field guide. I’ve put the first draft in the canvas.",
};

export const DESIGN = [
  {
    desktop: true,
    person: dan,
    time: "10:23 AM",
    text: "I’ve narrowed the cover options down to the ridge and the lake.",
  },
  {
    desktop: true,
    person: ines,
    time: "10:31 AM",
    text: "Here’s the ridge crop. There’s enough room for the title on the left.",
    photo: true,
  },
  {
    compact: true,
    person: sarah,
    time: "10:38 AM",
    text: "The first round of the field guide is ready to review.",
  },
  ROOT,
  {
    person: dan,
    time: "10:43 AM",
    text: "That works. I’ll check how the crop holds up on mobile.",
  },
];

export const ENGINEERING = [
  {
    desktop: true,
    person: sarah,
    time: "10:25 AM",
    text: "The field guide is on staging. The image crops are ready to check.",
  },
  {
    desktop: true,
    person: ines,
    time: "10:33 AM",
    text: "Can we keep the original aspect ratio on the article page?",
  },
  {
    desktop: true,
    person: dan,
    time: "10:36 AM",
    text: "Yes, the crop is only for the cover card.",
  },
  {
    compact: true,
    person: dan,
    time: "10:39 AM",
    text: "The preview is up. I’m checking the small-screen layout now.",
  },
  {
    person: sarah,
    time: "10:42 AM",
    text: "I tested the new image sizes. The page loads cleanly on a slow connection.",
  },
  {
    person: ines,
    time: "10:45 AM",
    text: "Great, let’s ship once the final copy lands.",
  },
];

export const THREAD = [
  ROOT,
  { person: dan, time: "10:44 AM", text: "Do we have the final crop?" },
];

export const SENT_REPLY = { person: YOU, time: "10:46 AM", ...REPLY };
