const CLEAR = "rgba(0, 0, 0, 0)";
const MASK_LAYER = "20";

export interface Moved {
  readonly after: DOMRect;
  readonly before: DOMRect;
  readonly element: HTMLElement;
}

export interface Glide {
  readonly x: number;
  readonly y: number;
}

export interface Motion {
  readonly element: Element;
  readonly forwards?: boolean;
  readonly id: string;
  readonly keyframes: Keyframe[];
}

interface Axis {
  readonly cap: (
    radius: number,
    line: number,
    edge: string,
    fill: string
  ) => string;
  readonly cross: "left" | "top";
  readonly crossSize: "height" | "width";
  readonly edgeColor: "border-bottom-color" | "border-right-color";
  readonly end: "bottom" | "right";
  readonly opens: string;
  readonly radius: (radius: number) => string;
  readonly size: "height" | "width";
  readonly start: "left" | "top";
  readonly translate: (at: number) => string;
}

const ring = (radius: number, line: number, edge: string, fill: string) =>
  `transparent ${radius - line}px, ${edge} ${radius - line}px ${radius}px, ${fill} ${radius}px`;

const AXES: readonly Axis[] = [
  {
    cap: (radius, line, edge, fill) =>
      [
        `radial-gradient(circle at 0 ${radius}px, ${ring(radius, line, edge, fill)}) 0 0 / ${radius}px ${radius}px no-repeat`,
        `radial-gradient(circle at 0 0, ${ring(radius, line, edge, fill)}) 0 100% / ${radius}px ${radius}px no-repeat`,
        `linear-gradient(to right, ${ring(radius, line, edge, fill)}) 0 ${radius}px / 100% calc(100% - ${2 * radius}px) no-repeat`,
        `linear-gradient(${fill}, ${fill}) ${radius}px 0 / calc(100% - ${radius}px) 100% no-repeat`,
      ].join(", "),
    cross: "top",
    crossSize: "height",
    edgeColor: "border-right-color",
    end: "right",
    opens: "borderLeft",
    radius: (radius) => `0 ${radius}px ${radius}px 0`,
    size: "width",
    start: "left",
    translate: (at) => `translateX(${at}px)`,
  },
  {
    cap: (radius, line, edge, fill) =>
      [
        `radial-gradient(circle at ${radius}px 0, ${ring(radius, line, edge, fill)}) 0 0 / ${radius}px ${radius}px no-repeat`,
        `radial-gradient(circle at 0 0, ${ring(radius, line, edge, fill)}) 100% 0 / ${radius}px ${radius}px no-repeat`,
        `linear-gradient(to bottom, ${ring(radius, line, edge, fill)}) ${radius}px 0 / calc(100% - ${2 * radius}px) 100% no-repeat`,
        `linear-gradient(${fill}, ${fill}) 0 ${radius}px / 100% calc(100% - ${radius}px) no-repeat`,
      ].join(", "),
    cross: "left",
    crossSize: "width",
    edgeColor: "border-bottom-color",
    end: "bottom",
    opens: "borderTop",
    radius: (radius) => `0 0 ${radius}px ${radius}px`,
    size: "height",
    start: "top",
    translate: (at) => `translateY(${at}px)`,
  },
];

const backdrop = (element: Element) => {
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    const colour = getComputedStyle(at).backgroundColor;
    if (colour !== CLEAR) {
      return colour;
    }
  }
  return getComputedStyle(document.body).backgroundColor;
};

export const glideFrames = ({ x, y }: Glide): Keyframe[] => [
  { transform: `translate(${x}px, ${y}px)` },
  { transform: "none" },
];

export const edgeStrips = (
  { after, before, element }: Moved,
  glide: Glide,
  restore: (undo: () => void) => void
): Motion[] => {
  const container = element.parentElement;
  if (container === null) {
    return [];
  }
  const style = getComputedStyle(element);
  const radius = Math.max(1, Number.parseFloat(style.borderTopRightRadius));
  const line = Number.parseFloat(style.borderTopWidth) || 1;
  const edge = style.borderTopColor;
  const surface = style.backgroundColor;
  const frame = container.getBoundingClientRect();
  const origin = {
    left: frame.left + container.clientLeft,
    top: frame.top + container.clientTop,
  };
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative";
    restore(() => container.style.removeProperty("position"));
  }
  if (style.position === "static") {
    element.style.position = "relative";
    restore(() => element.style.removeProperty("position"));
  }
  return AXES.flatMap((axis) => {
    const change = before[axis.size] - after[axis.size];
    if (Math.abs(change) < 0.5) {
      return [];
    }
    const shrinks = change > 0;
    const reach = shrinks ? change : -change;
    const wrapper = document.createElement("div");
    const inner = document.createElement("div");
    const from = shrinks
      ? after[axis.end] - radius
      : after[axis.end] - reach - radius;
    Object.assign(wrapper.style, {
      position: "absolute",
      overflow: "hidden",
      pointerEvents: "none",
      [axis.start]: `${from - origin[axis.start]}px`,
      [axis.size]: `${reach + radius}px`,
      [axis.cross]: `${after[axis.cross] - origin[axis.cross]}px`,
      [axis.crossSize]: `${after[axis.crossSize]}px`,
      zIndex: shrinks ? "" : MASK_LAYER,
    });
    Object.assign(
      inner.style,
      shrinks
        ? {
            boxSizing: "border-box",
            width: "100%",
            height: "100%",
            background: surface,
            border: `${line}px solid ${edge}`,
            [axis.opens]: "none",
            borderRadius: axis.radius(radius),
          }
        : {
            width: "100%",
            height: "100%",
            background: axis.cap(radius, line, edge, backdrop(container)),
          }
    );
    wrapper.dataset.layoutEdge = shrinks ? "surface" : "backdrop";
    wrapper.dataset.layoutAxis = axis.size === "width" ? "x" : "y";
    wrapper.append(inner);
    if (shrinks) {
      container.insertBefore(wrapper, element);
      element.style.setProperty(axis.edgeColor, "transparent");
      restore(() => element.style.removeProperty(axis.edgeColor));
    } else {
      element.after(wrapper);
    }
    restore(() => wrapper.remove());
    return [
      { element: wrapper, id: "layout-glide", keyframes: glideFrames(glide) },
      {
        element: inner,
        forwards: true,
        id: "layout-edge",
        keyframes: [
          { transform: "none" },
          { transform: axis.translate(shrinks ? -reach : reach) },
        ],
      },
    ];
  });
};
