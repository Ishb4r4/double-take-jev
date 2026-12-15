import { rng } from "../src/code.mjs";
import { glass } from "./glass.js";

// Physical arcs of little fragments from the original picture. Cheap
// compositor-only effects, no animation loop when the player is idle.
export function celebrate(origin, s, hero = false) {
  if (!origin || s.reduced || !origin.animate || !origin.isConnected) return;
  const pieces = glass(s.photo, s.report.candidates);
  const random = rng(Math.floor(performance.now()));
  const r = origin.getBoundingClientRect();
  const burst = document.createElement("div");
  burst.className = "dt-burst";
  burst.setAttribute("aria-hidden", "true");
  const parent = document.querySelector("main");
  const bounds = parent.getBoundingClientRect();
  const x = r.left + r.width / 2 - bounds.left,
    y = r.top + r.height / 2 - bounds.top;
  burst.style.cssText = `position:absolute;pointer-events:none;z-index:5;left:${x}px;top:${y}px`;
  parent.append(burst);
  const count = hero ? 60 : 25;
  const reach = (hero ? 0.65 : 0.41) * Math.min(innerWidth, innerHeight);
  for (let i = 0; i < count; i++) {
    const chip = pieces[i % 9],
      symbol = i % 4 === 0,
      size = (symbol ? 18 : 4) + random() * (symbol ? 12 : 6);
    const particle = document.createElement(symbol ? "img" : "i");
    if (symbol) {
      particle.src = chip.url;
      particle.alt = "";
    } else particle.style.background = "rgb(" + chip.tone + ")";
    particle.style.cssText += `;position:absolute;border-radius:2px;top:0;left:0;opacity:0;width:${size}px;height:${symbol ? size : size * 0.49}px;`;
    burst.append(particle);
    const phi = ((i + random()) * 2 * Math.PI) / count;
    const dx = reach * (0.55 + random() * 0.75) * Math.sin(phi),
      dy = reach * (Math.cos(phi) - 0.38) * (0.8 + 0.5 * random()),
      omega = random() * 650 - 325;
    const frames = [0, 0.12, 0.35, 0.6, 0.83, 1].map((t) => {
      const speed = 1 - Math.pow(1 - t, 2.4),
        fall = reach * t * t * 0.9;
      return {
        transform: `translate(${dx * speed}px,${dy * speed + fall}px) rotate(${omega * t}deg) scale(${0.48 + Math.sin(t * 3.12) * 0.71})`,
        opacity: t < 0.02 || t > 0.97 ? 0 : t < 0.63 ? 0.96 : 0.41,
        offset: t,
      };
    });
    particle.animate(frames, { duration: (hero ? 1130 : 765) + random() * 300, delay: random() * 90 });
  }
  setTimeout(() => burst.remove(), 1700);
}
