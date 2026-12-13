import { useEffect, useRef } from "react";

const COLORS = ["#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#8b5cf6", "#ec4899", "#f97316", "#14b8a6"];
const COUNT = 110;

// Canvas confetti shower that fires once when `active` flips to true.
// Rendered as an absolute overlay — parent must be `position: relative overflow-hidden`.
export const ConfettiBurst = ({ active }) => {
  const canvasRef = useRef(null);
  const frameRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    // Size the canvas to its rendered dimensions
    const W = canvas.offsetWidth || 480;
    const H = canvas.offsetHeight || 320;
    canvas.width = W;
    canvas.height = H;

    const particles = Array.from({ length: COUNT }, () => ({
      x: W / 2 + (Math.random() - 0.5) * 100,
      y: H * 0.42,
      vx: (Math.random() - 0.5) * 15,
      vy: -(Math.random() * 13 + 4),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      w: Math.random() * 10 + 4,
      h: Math.random() * 5 + 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.28,
      gravity: 0.38,
      drag: 0.992,
      life: 1,
      decay: Math.random() * 0.013 + 0.007,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      let alive = false;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive = true;
        p.vy += p.gravity;
        p.vx *= p.drag;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotSpeed;
        p.life -= p.decay;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive) frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
