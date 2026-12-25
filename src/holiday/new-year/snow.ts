/** Одна снежинка. Чем больше depth (0…1), тем она ближе к зрителю: крупнее,
 * быстрее и ярче. Самые близкие рисуются шестилучевыми кристаллами. */
export type Flake = {
  x: number;
  y: number;
  depth: number;
  /** Сдвиг качания, чтобы снежинки не качались в такт. */
  phase: number;
  angle: number;
};

const AREA_PER_FLAKE = 6500;
const MIN_FLAKES = 45;
const MAX_FLAKES = 240;
const CRYSTAL_DEPTH = 0.86;
/** Запас за краями, чтобы снежинки не появлялись на виду. */
const MARGIN = 12;

export function flakeCount(width: number, height: number): number {
  return Math.round(Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, (width * height) / AREA_PER_FLAKE)));
}

export function createFlake(width: number, height: number, random: () => number = Math.random): Flake {
  return {
    x: random() * width,
    y: random() * height,
    depth: random(),
    phase: random() * Math.PI * 2,
    angle: random() * Math.PI,
  };
}

export function isCrystal(flake: Flake): boolean {
  return flake.depth > CRYSTAL_DEPTH;
}

export function flakeRadius(flake: Flake): number {
  return isCrystal(flake) ? 4 + flake.depth * 3 : 0.8 + flake.depth * 2.2;
}

export function flakeOpacity(flake: Flake): number {
  return 0.35 + flake.depth * 0.6;
}

/** Где снежинка окажется через seconds секунд. Упавшая начинает сверху. */
export function moveFlake(flake: Flake, seconds: number, width: number, height: number): Flake {
  const phase = flake.phase + seconds * (0.6 + flake.depth * 0.6);
  const y = flake.y + (18 + flake.depth * 46) * seconds;
  const x = flake.x + (Math.sin(phase) * 14 + 5) * seconds;
  return {
    ...flake,
    phase,
    angle: flake.angle + seconds * 0.5,
    x: x > width + MARGIN ? -MARGIN : x < -MARGIN ? width + MARGIN : x,
    y: y > height + MARGIN ? -MARGIN : y,
  };
}
