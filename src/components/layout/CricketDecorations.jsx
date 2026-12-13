import batsman1 from "../../assets/decorations/batsman-1.png";
import batsman2 from "../../assets/decorations/batsman-2.png";
import batsman3 from "../../assets/decorations/batsman-3.png";
import batsman4 from "../../assets/decorations/batsman-4.png";
import bat from "../../assets/decorations/bat.png";
import ball from "../../assets/decorations/ball.png";

// Scattered sketch-style cricket motifs (docs/elements) — small, faint, and
// gently "swimming" via the .animate-clay-swim(-spin) utilities (index.css)
// so the app feels alive without competing with real content. Mounted once
// at the app root (fixed positioning needs no layout wrapper), so it
// silently covers every page/route.
//
// Two staggered instances of every motif (batsmen/bat drift + sway, balls
// drift + tumble), each with its own position, size, swim distance/duration
// and delay so the set never looks synchronized or repetitive.
const ITEMS = [
  { src: batsman1, top: "8%", left: "4%", size: "5rem", opacity: 0.16, spin: false, rot: "-8deg", swim: [30, -25, 55, 10, 15, 30], duration: "24s", delay: "0s" },
  { src: batsman1, top: "55%", left: "80%", size: "3.75rem", opacity: 0.13, spin: false, rot: "10deg", swim: [-25, 20, -45, -15, -10, 30], duration: "27s", delay: "3s" },

  { src: batsman2, top: "78%", left: "6%", size: "5.5rem", opacity: 0.16, spin: false, rot: "5deg", swim: [35, -20, 60, 20, 20, -25], duration: "26s", delay: "0.8s" },
  { src: batsman2, top: "22%", left: "70%", size: "4rem", opacity: 0.12, spin: false, rot: "-6deg", swim: [-30, 25, -20, 45, -35, 10], duration: "22s", delay: "5s" },

  { src: batsman3, top: "38%", left: "-2%", size: "4.5rem", opacity: 0.14, spin: false, rot: "-4deg", swim: [40, 15, 65, -20, 25, 30], duration: "28s", delay: "2s" },
  { src: batsman3, top: "88%", left: "62%", size: "3.5rem", opacity: 0.15, spin: false, rot: "8deg", swim: [-20, -30, -50, -5, -15, -35], duration: "21s", delay: "6.5s" },

  { src: batsman4, top: "4%", left: "45%", size: "4rem", opacity: 0.13, spin: false, rot: "3deg", swim: [25, 30, 50, -15, 10, 40], duration: "25s", delay: "1.6s" },
  { src: batsman4, top: "65%", left: "20%", size: "3.25rem", opacity: 0.12, spin: false, rot: "-10deg", swim: [-35, -15, -55, 25, -20, -10], duration: "23s", delay: "4.2s" },

  { src: bat, top: "62%", left: "92%", size: "4.5rem", opacity: 0.15, spin: false, rot: "18deg", swim: [-30, 20, -50, -20, -15, 25], duration: "26s", delay: "1.2s" },
  { src: bat, top: "10%", left: "18%", size: "3.25rem", opacity: 0.12, spin: false, rot: "-22deg", swim: [30, -15, 45, 25, 10, -20], duration: "24s", delay: "7s" },

  { src: ball, top: "14%", left: "88%", size: "3rem", opacity: 0.2, spin: true, swim: [-30, 25, -45, -10, -20, 30], duration: "18s", delay: "0.5s" },
  { src: ball, top: "90%", left: "40%", size: "2.5rem", opacity: 0.18, spin: true, swim: [35, -20, 55, 15, 15, -30], duration: "16s", delay: "3.8s" },
  { src: ball, top: "48%", left: "50%", size: "2rem", opacity: 0.15, spin: true, swim: [-25, -20, -40, 20, -10, 35], duration: "20s", delay: "9s" },
  { src: ball, top: "30%", left: "10%", size: "2.25rem", opacity: 0.16, spin: true, swim: [25, 20, 40, -25, 15, -15], duration: "19s", delay: "5.5s" },
];

export const CricketDecorations = () => (
  <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
    {ITEMS.map((item, i) => {
      const [x1, y1, x2, y2, x3, y3] = item.swim;
      return (
        // Static tilt lives on this wrapper (unanimated) so the animated
        // element's own `transform` is left free for the swim keyframes —
        // combining a var() rotate with the translate keyframes in one rule
        // made the build drop the whole @keyframes block (see index.css).
        <div key={i} className="absolute" style={{ top: item.top, left: item.left, transform: `rotate(${item.rot ?? "0deg"})` }}>
          <img
            src={item.src}
            alt=""
            className={`block object-contain ${item.spin ? "animate-clay-swim-spin" : "animate-clay-swim"}`}
            style={{
              width: item.size,
              opacity: item.opacity,
              animationDelay: item.delay,
              "--swim-duration": item.duration,
              "--swim-x1": `${x1}px`,
              "--swim-y1": `${y1}px`,
              "--swim-x2": `${x2}px`,
              "--swim-y2": `${y2}px`,
              "--swim-x3": `${x3}px`,
              "--swim-y3": `${y3}px`,
            }}
          />
        </div>
      );
    })}
  </div>
);
