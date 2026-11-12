export type Field = (x: number, y: number) => number;
type Light = readonly [number, number, number];
type Random = () => number;

const TAU = Math.PI * 2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const lightOf = (random: Random, lift = 0.65): Light => {
  const angle = -Math.PI / 2 + (random() - 0.5) * 1.8;
  const length = Math.hypot(1, lift);
  return [Math.cos(angle) / length, Math.sin(angle) / length, lift / length];
};

const shade = (dx: number, dy: number, light: Light, ambient = 0.1) => {
  const distance = dx * dx + dy * dy;
  if (distance > 1) {
    return 0;
  }
  const dz = Math.sqrt(1 - distance);
  return clamp(
    ambient + Math.max(0, dx * light[0] + dy * light[1] + dz * light[2])
  );
};

const ball =
  (cx: number, cy: number, radius: number, light: Light, ambient = 0.1) =>
  (x: number, y: number) =>
    shade((x - cx) / radius, (y - cy) / radius, light, ambient);

const sphere = (random: Random): Field =>
  ball(0.5, 0.52, 0.32 + random() * 0.04, lightOf(random));

const moon = (random: Random): Field => {
  const angle = (random() < 0.5 ? 0 : Math.PI) + (random() - 0.5) * 0.6;
  const light: Light = [Math.cos(angle) * 0.98, Math.sin(angle) * 0.98, 0.2];
  return ball(0.5, 0.5, 0.34, light, 0);
};

const planet = (random: Random): Field => {
  const body = ball(0.5, 0.5, 0.22, lightOf(random));
  const tilt = (random() - 0.5) * 0.9;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return (x, y) => {
    const dx = x - 0.5;
    const dy = y - 0.5;
    const u = dx * cos + dy * sin;
    const v = -dx * sin + dy * cos;
    const reach = Math.hypot(u / 0.44, v / 0.13);
    const ring = reach > 0.7 && reach < 1 ? 0.55 + (1 - reach) * 0.9 : 0;
    const lit = body(x, y);
    if (lit === 0) {
      return ring;
    }
    return ring > 0 && v > 0 ? ring : lit;
  };
};

const twins = (random: Random): Field => {
  const light = lightOf(random);
  const angle = random() * TAU;
  const big = ball(0.46, 0.54, 0.27, light);
  const small = ball(
    0.46 + Math.cos(angle) * 0.36,
    0.54 + Math.sin(angle) * 0.36,
    0.1,
    light
  );
  return (x, y) => Math.max(big(x, y), small(x, y));
};

const torus = (random: Random): Field => {
  const light = lightOf(random, 0.9);
  return (x, y) => {
    const dx = x - 0.5;
    const dy = y - 0.5;
    const distance = Math.hypot(dx, dy) || 1;
    const t = (distance - 0.25) / 0.13;
    if (Math.abs(t) >= 1) {
      return 0;
    }
    const nx = (dx / distance) * t;
    const ny = (dy / distance) * t;
    return clamp(
      0.1 + nx * light[0] + ny * light[1] + Math.sqrt(1 - t * t) * light[2]
    );
  };
};

const capsule = (random: Random): Field => {
  const light = lightOf(random);
  const angle = (random() - 0.5) * 1.6;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return (x, y) => {
    const dx = x - 0.5;
    const dy = y - 0.5;
    const along = Math.max(-0.2, Math.min(0.2, dx * cos + dy * sin));
    return shade((dx - along * cos) / 0.17, (dy - along * sin) / 0.17, light);
  };
};

const blob = (random: Random): Field => {
  const balls = Array.from({ length: 4 }, () => ({
    x: 0.3 + random() * 0.4,
    y: 0.3 + random() * 0.4,
    r: 0.1 + random() * 0.08,
  }));
  return (x, y) => {
    const sum = balls.reduce(
      (total, item) =>
        total + (item.r * item.r) / ((x - item.x) ** 2 + (y - item.y) ** 2),
      0
    );
    return sum < 1 ? 0 : clamp((sum - 1) * 0.35 + 0.2) * (1.1 - y * 0.6);
  };
};

export const PICTURE_SHAPES: readonly ((random: Random) => Field)[] = [
  sphere,
  moon,
  planet,
  twins,
  torus,
  capsule,
  blob,
];
