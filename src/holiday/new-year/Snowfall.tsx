"use client";

import { useEffect, useRef } from "react";
import {
  createFlake,
  flakeCount,
  flakeOpacity,
  flakeRadius,
  isCrystal,
  moveFlake,
  type Flake,
} from "./snow";

const MAX_PIXEL_RATIO = 2;
/** После паузы (другая вкладка) снег продолжает, а не прыгает вперёд. */
const MAX_STEP_SECONDS = 0.05;
const SPRITE_SIZE = 64;

/** Кристалл рисуется один раз, потом только поворачивается и копируется. */
function drawCrystalSprite(): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const ctx = sprite.getContext("2d");
  if (!ctx) return sprite;
  ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let arm = 0; arm < 6; arm++) {
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -28);
    for (const [from, size] of [
      [-11, 6],
      [-19, 7],
    ]) {
      ctx.moveTo(-size, from - size);
      ctx.lineTo(0, from);
      ctx.lineTo(size, from - size);
    }
    ctx.rotate(Math.PI / 3);
  }
  ctx.stroke();
  return sprite;
}

function drawFlakes(ctx: CanvasRenderingContext2D, flakes: Flake[], crystal: HTMLCanvasElement) {
  for (const flake of flakes) {
    const radius = flakeRadius(flake);
    ctx.globalAlpha = flakeOpacity(flake);
    if (isCrystal(flake)) {
      ctx.save();
      ctx.translate(flake.x, flake.y);
      ctx.rotate(flake.angle);
      ctx.drawImage(crystal, -radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Снегопад на всю ширину и высоту баннера. Пока баннер не виден на экране,
 * ничего не рисуется; при «уменьшить движение» снег стоит на месте. */
export default function Snowfall({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const crystal = drawCrystalSprite();
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let lastTime = 0;

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      drawFlakes(ctx, flakes, crystal);
    }

    function tick(time: number) {
      const seconds = lastTime ? Math.min((time - lastTime) / 1000, MAX_STEP_SECONDS) : 0;
      lastTime = time;
      flakes = flakes.map((flake) => moveFlake(flake, seconds, width, height));
      draw();
      frame = requestAnimationFrame(tick);
    }

    const resizeObserver = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = Array.from({ length: flakeCount(width, height) }, () => createFlake(width, height));
      draw();
    });
    resizeObserver.observe(canvas);

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      lastTime = 0;
      if (entry.isIntersecting && !isStill) frame = requestAnimationFrame(tick);
    });
    visibilityObserver.observe(canvas);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
