import { motionTiming } from "@avazal/ui/lib/motion";
import { flushSync } from "react-dom";
import {
  edgeStrips,
  type Glide,
  glideFrames,
  type Motion,
  type Moved,
} from "@/panes/motion/edge-strips";
import { holdLayout, releaseLayout, takePlaced } from "@/panes/pane-store";

const PLANES = "[data-pane-card]";
const BOXES = "[data-pane-card] > [data-card-surface], [data-composer-card]";
const RIDERS =
  '[data-slot="sidebar-container"], [data-design="tab-bar"], [data-layout-rider], .layout-end, .layout-centre';
const SIDEBAR = '[data-slot="sidebar-container"]';
const DROP_ZONE = '[data-pane-drop-zone]:not([data-pane-drop-zone="tab"])';
const LEAVING_LAYER = "30";
const ENTERING_LAYER = "1";

interface Running {
  readonly stop: () => void;
}

let current: Running | null = null;

let keyed = false;

if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => (keyed = true), true);
  document.addEventListener("pointerdown", () => (keyed = false), true);
}

interface Plane {
  readonly docked: boolean;
  readonly element: HTMLElement;
  readonly rect: DOMRect;
}

type Planes = ReadonlyMap<string, Plane>;

const planes = (): Planes =>
  new Map(
    Array.from(document.querySelectorAll<HTMLElement>(PLANES), (element) => [
      element.dataset.paneCard ?? "",
      {
        docked: element.hasAttribute("data-pane-docked"),
        element,
        rect: element.getBoundingClientRect(),
      },
    ])
  );

const rects = (selector: string) =>
  new Map(
    Array.from(document.querySelectorAll<HTMLElement>(selector), (element) => [
      element,
      element.getBoundingClientRect(),
    ])
  );

const edgeTravel = (from: Planes, to: Planes, pane: Plane) => {
  const beside = [...from]
    .filter(([id, card]) => to.has(id) && card.rect.right <= pane.rect.left + 1)
    .sort(([, one], [, two]) => two.rect.right - one.rect.right)[0];
  const landed = beside === undefined ? undefined : to.get(beside[0]);
  return beside === undefined || landed === undefined
    ? null
    : Math.abs(landed.rect.right - beside[1].rect.right);
};

const anchor = (element: Element, before: DOMRect, after: DOMRect): Glide => {
  const y = before.top - after.top;
  if (element.classList.contains("layout-end")) {
    return { x: before.right - after.right, y };
  }
  if (element.classList.contains("layout-centre")) {
    return {
      x: (before.left + before.right - after.left - after.right) / 2,
      y,
    };
  }
  return { x: before.left - after.left, y };
};

const relative = (
  element: Element,
  glide: Glide,
  glides: ReadonlyMap<Element, Glide>
): Glide => {
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    const outer = glides.get(at);
    if (outer !== undefined) {
      return { x: glide.x - outer.x, y: glide.y - outer.y };
    }
  }
  return glide;
};

const still = ({ x, y }: Glide) => Math.abs(x) < 0.5 && Math.abs(y) < 0.5;

const leave = (plane: Plane, restore: (undo: () => void) => void) => {
  const layer = document.createElement("div");
  Object.assign(layer.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: LEAVING_LAYER,
  });
  layer.inert = true;
  Object.assign(plane.element.style, {
    position: "absolute",
    margin: "0",
    left: `${plane.rect.left}px`,
    top: `${plane.rect.top}px`,
    width: `${plane.rect.width}px`,
    height: `${plane.rect.height}px`,
  });
  layer.append(plane.element);
  document.body.append(layer);
  restore(() => layer.remove());
};

const enterFrames = (docked: boolean, travel: number | null): Keyframe[] =>
  docked
    ? [
        {
          transform:
            travel === null ? "translateX(100%)" : `translateX(${travel}px)`,
        },
        { transform: "none" },
      ]
    : [
        { opacity: 0, transform: "scale(0.97)" },
        { opacity: 1, transform: "none" },
      ];

const settleFrames = (zone: DOMRect, rect: DOMRect): Keyframe[] => [
  {
    transformOrigin: "0 0",
    transform: `translate(${zone.left - rect.left}px, ${zone.top - rect.top}px) scale(${zone.width / rect.width}, ${zone.height / rect.height})`,
  },
  { transformOrigin: "0 0", transform: "none" },
];

const FADE_IN: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const FADE_OUT: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];

export const interruptLayoutMotion = () => {
  const running = current !== null;
  current?.stop();
  return running;
};

interface Change {
  readonly after: Planes;
  readonly before: Planes;
  readonly boxes: readonly Moved[];
  readonly dropped: Plane | undefined;
  readonly restore: (undo: () => void) => void;
  readonly riders: readonly Moved[];
  readonly zone: DOMRect | undefined;
}

const leavingId = (plane: Plane, reduced: boolean) => {
  if (reduced) {
    return "fade-out";
  }
  return plane.docked ? "pane-slide-out" : "pane-exit";
};

const enterMotions = ({
  after,
  before,
  dropped,
  restore,
  zone,
}: Change): Motion[] => [
  ...(dropped === undefined || zone === undefined
    ? []
    : [
        {
          element: dropped.element,
          id: "pane-enter",
          keyframes: settleFrames(zone, dropped.rect),
        },
      ]),
  ...[...after]
    .filter(([id, plane]) => !before.has(id) && plane !== dropped)
    .map(([, plane]): Motion => {
      plane.element.style.zIndex = ENTERING_LAYER;
      restore(() => plane.element.style.removeProperty("z-index"));
      return {
        element: plane.element,
        id: plane.docked ? "pane-slide-in" : "pane-enter",
        keyframes: enterFrames(plane.docked, edgeTravel(after, before, plane)),
      };
    }),
];

const leaveMotions = (
  leaving: readonly Plane[],
  { after, before, restore }: Change,
  reduced: boolean
): Motion[] =>
  leaving.map((plane) => {
    leave(plane, restore);
    return {
      element: plane.element,
      forwards: true,
      id: leavingId(plane, reduced),
      keyframes: reduced
        ? FADE_OUT
        : enterFrames(
            plane.docked,
            edgeTravel(before, after, plane)
          ).toReversed(),
    };
  });

const fadeMotions = (riders: readonly Moved[]): Motion[] =>
  riders
    .filter(
      ({ after: now, before: then, element }) =>
        element.matches(SIDEBAR) && now.left > then.left
    )
    .map(({ element }) => ({ element, id: "fade-in", keyframes: FADE_IN }));

const glideMotions = ({ boxes, restore, riders }: Change): Motion[] => {
  const shifts = new Map<Element, Glide>(
    [...boxes, ...riders].map(({ after: now, before: then, element }) => [
      element,
      anchor(element, then, now),
    ])
  );
  const glideOf = (element: Element) =>
    relative(element, shifts.get(element) ?? { x: 0, y: 0 }, shifts);
  return [
    ...boxes.flatMap((box) => edgeStrips(box, glideOf(box.element), restore)),
    ...[...boxes, ...riders].flatMap(({ element }): Motion[] => {
      const glide = glideOf(element);
      return still(glide)
        ? []
        : [{ element, id: "layout-glide", keyframes: glideFrames(glide) }];
    }),
  ];
};

const play = (
  motions: readonly Motion[],
  timing: { readonly duration: number; readonly easing: string },
  undo: readonly (() => void)[]
) => {
  const animations = motions.map(({ element, forwards, id, keyframes }) => {
    const animation = element.animate(keyframes, {
      ...timing,
      fill: forwards ? "forwards" : "backwards",
    });
    animation.id = id;
    return animation;
  });
  let stopped = false;
  const running: Running = {
    stop: () => {
      if (stopped) {
        return;
      }
      stopped = true;
      for (const animation of animations) {
        animation.cancel();
      }
      for (const step of undo.toReversed()) {
        step();
      }
      if (current === running) {
        current = null;
      }
      releaseLayout();
    },
  };
  current = running;
  Promise.all(animations.map((animation) => animation.finished))
    .catch(() => undefined)
    .finally(running.stop);
};

interface Start {
  readonly before: Planes;
  readonly boxesBefore: ReadonlyMap<HTMLElement, DOMRect>;
  readonly reduced: boolean;
  readonly ridersBefore: ReadonlyMap<HTMLElement, DOMRect>;
  readonly zone: DOMRect | undefined;
}

const playChange = ({
  before,
  boxesBefore,
  reduced,
  ridersBefore,
  zone,
}: Start) => {
  const after = planes();
  const placed = takePlaced();
  const dropped =
    zone === undefined || placed === null ? undefined : after.get(placed);
  const moved = (from: ReadonlyMap<HTMLElement, DOMRect>): Moved[] =>
    [...from].flatMap(([element, rect]) =>
      element.isConnected && !dropped?.element.contains(element)
        ? [{ after: element.getBoundingClientRect(), before: rect, element }]
        : []
    );
  const undo: (() => void)[] = [];
  const change: Change = {
    after,
    before,
    boxes: moved(boxesBefore),
    dropped,
    restore: (step) => undo.push(step),
    riders: moved(ridersBefore),
    zone,
  };
  const leaving = [...before]
    .filter(([id, plane]) => !(after.has(id) || plane.element.isConnected))
    .map(([, plane]) => plane);
  const closing =
    leaving.length > 0 ||
    change.boxes.some(
      ({ after: now, before: then }) => now.width > then.width + 0.5
    );
  const { duration, easing } = motionTiming(
    closing ? "layout-close" : "layout-open",
    "layout"
  );
  const motions = reduced
    ? [...leaveMotions(leaving, change, true), ...fadeMotions(change.riders)]
    : [
        ...enterMotions(change),
        ...leaveMotions(leaving, change, false),
        ...glideMotions(change),
      ];
  play(motions, { duration: reduced ? duration / 2 : duration, easing }, undo);
};

export const animateLayout = (update: () => void) => {
  current?.stop();
  if (keyed) {
    update();
    return;
  }
  takePlaced();
  holdLayout();
  const start: Start = {
    before: planes(),
    boxesBefore: rects(BOXES),
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    ridersBefore: rects(RIDERS),
    zone: document.querySelector(DROP_ZONE)?.getBoundingClientRect(),
  };
  flushSync(update);
  const frame = requestAnimationFrame(() => {
    current = null;
    playChange(start);
  });
  const pending: Running = {
    stop: () => {
      cancelAnimationFrame(frame);
      if (current === pending) {
        current = null;
      }
      releaseLayout();
    },
  };
  current = pending;
};
