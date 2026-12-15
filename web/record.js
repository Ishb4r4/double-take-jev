import { glass } from "./glass.js";
import { beat, pickup, rate } from "../src/music.mjs";

// The grooves have four windows, one for each actual note envelope.
// SVG keeps the signal legible on both phones and large displays.
const tau = Math.PI * 2;
const point = (a, r) => (250 + Math.sin(a) * r).toFixed(2) + " " + (250 - Math.cos(a) * r).toFixed(2);
export const colors = ["#ff529e", "#60e2ff", "#d4ff73"];
export const two = (i) => String(i + 1).padStart(2, "0");
export function recordHTML(label, interactive = true) {
  const tag = interactive ? "button" : "div";
  return `<div class="mx-art">
  <${tag} class="mx-turn" ${interactive ? 'type="button" data-do="spin" aria-label="' + label + '"' : 'aria-hidden="true"'}>
    <span class="mx-aurora"></span>
    <span class="mx-plate">
      <span class="mx-groove"></span>
      <span class="mx-vault"></span>
      <span class="mx-center">
        <svg aria-hidden="true" viewBox="0 0 200 200" class="mx-credits"><defs><path d="M 100 100 m -85 0 a 85 85 0 1 1 170 0 a 85 85 0 1 1 -170 0" id="mx-track"/></defs>
          <text><textPath href="#mx-track" startOffset="25%">DOUBLE TAKE</textPath></text>
          <text><textPath href="#mx-track" startOffset="75%">ONE WRONG NOTE</textPath></text>
          <path d="M11 94 13 98 17 100 13 102 11 106 9 102 5 100 9 98Z M189 94 191 98 195 100 191 102 189 106 187 102 183 100 187 98Z"/>
        </svg>
        <img alt="" class="mx-gem" draggable="false"><span class="mx-flash"></span>
      </span>
    </span>
    <svg class="mx-meter" viewBox="0 0 500 500" aria-hidden="true">
      <circle cx="250" cy="250" r="218" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1"/>
      ${Array.from({ length: 4 }, (_, i) => `<g class="mx-seg" stroke="currentColor" fill="none"><path class="mx-bins" stroke-width="2.5" stroke-linecap="round"/><path stroke-width="3" d="M${point(((i + 0.02) * tau) / 4, 211)} A211 211 0 0 1 ${point(((i + 0.98) * tau) / 4, 211)}"/></g>`).join("")}
    </svg>
    <span class="mx-hand"></span>
  </${tag}>
 </div>`;
}

export function record(main, s) {
  const root = main.querySelector(".mx-turn"),
    gem = root.querySelector(".mx-gem");
  const pieces = glass(s.photo, s.report.candidates);
  const seg = [...root.querySelectorAll(".mx-seg")],
    flash = root.querySelector(".mx-flash");
  let index = -1,
    last = -1;
  function setGem(id) {
    if (index === id) return;
    root.style.setProperty("--tint", pieces[id].tone);
    gem.src = pieces[id].url;
    if (index !== -1 && !s.reduced && gem.animate)
      gem.animate(
        [
          { transform: "scale(.4) rotate(-30deg)", opacity: 0.15 },
          { transform: "scale(1.10) rotate(4deg)", offset: 0.72 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 390, easing: "ease-out" },
      );
    index = id;
  }
  function draw(word, samples) {
    for (let j = 0; j < 4; j++) {
      const group = seg[j];
      let d = "";
      for (let i = 0; i < 48; i++) {
        const a = ((j + 0.026 + (0.948 * i) / 47) * tau) / 4;
        let energy = 0;
        if (samples) {
          const k = Math.floor((pickup + beat * (j + i / 48)) * rate);
          for (let m = 0; m < 240; m++) energy += samples[k + m] ** 2;
          energy = Math.sqrt(energy / 240);
        }
        const h = 2 + Math.min(26, energy * 72 * (0.88 + 0.22 * Math.cos(i * 1.31 + j)));
        d += "M" + point(a, 218) + " L" + point(a, 218 + h);
      }
      group.querySelector("path").setAttribute("d", d);
      group.style.color = colors[word[j]] || "#a796bb";
    }
  }
  function light(at = -1, tone = null) {
    if (at !== last) {
      seg.forEach((g, i) => g.classList.toggle("mx-on", at === i));
      last = at;
    }
    root.classList.toggle("mx-lit", at >= 0);
    if (tone !== null) root.style.setProperty("--light", colors[tone]);
  }
  function tick(pos) {
    root.style.setProperty("--pos", pos + "turn");
  }
  function reveal(v) {
    flash.textContent = v;
    root.classList.toggle("show-note", Boolean(v));
  }
  return { root, setGem, draw, light, tick, reveal, pieces };
}
