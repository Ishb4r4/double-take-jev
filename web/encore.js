// A short call and response on the same transport as the verified WAV.
// Each side can be followed visually without listening or another click.
import { encore, phraseAt } from "../src/encore.mjs";
import { rate, beat, loopSeconds, pickup } from "../src/music.mjs";
import { labels } from "../src/code.mjs";
import { colors } from "./record.js";
import { beatHit, drumEvents } from "../src/beat.mjs";
import { ring } from "./pulse-ring.js";
import { reward } from "./biti.js";
import { celebrate } from "./celebrate.js";

export function bow(stage, s, base, pair, pattern, onHit, imported = false) {
  const { tr, icon, report, audio } = s;
  const all = base.every((n) => n === null);
  const { pcm, parts } = encore(base, pair, report.seed);
  const titles = imported
    ? [tr("Voz 1", "Solo 1"), tr("Voz 2", "Solo 2"), tr("Juntos", "Together")]
    : [
        all
          ? tr("Sua primeira nota", "Your first note")
          : s.live && report.result.corrected === null
            ? "Jev"
            : tr("A pista", "The clue"),
        all ? tr("Sua segunda nota", "Your second note") : tr("Você", "You"),
        tr("Juntos", "Together"),
      ];
  const scene = document.createElement("div");
  scene.className = "ct-bow";
  scene.innerHTML = `<div class="ct-record" aria-hidden="true"></div>
   <img class="ct-biti" alt="" draggable="false" src="${s.packet.coach}">
   <div class="ct-voices" aria-hidden="true">${parts
     .slice(0, 2)
     .map((w, i) => {
       const k = w.findIndex((n) => n !== null),
         n = w[k];
       return `<div style="--tone:${colors[n]}"><b>${labels[n]}</b><span>${i === 0 && !all ? titles[0] : all ? "0" + (k + 1) : titles[1]}</span></div>`;
     })
     .join("")}</div>
   <div class="ct-drumdots" aria-hidden="true">${Array.from({ length: 8 }, () => "<i></i>").join("")}</div>
   <button class="ct-drum" type="button" aria-label="${tr("Tocar uma batida com o Biti", "Tap a beat with Biti")}">${icon("vinyl")}${tr("Batuque", "Tap along")}</button>`;
  const surface = stage.querySelector(".ct-surface");
  const canvas = stage.querySelector(".ct-wave");
  const tag = stage.querySelector(".ct-tag");
  const voices = scene.querySelectorAll(".ct-voices div");
  const drum = scene.querySelector(".ct-drum");
  surface.append(scene);
  stage.classList.add("ct-live-duet");
  let last = -1,
    old = -1,
    done = false,
    release = () => {};
  // Your eight strikes form a bar. During the second pass Biti replies
  // between hits. Gestures snap to the nearest eighth, without a penalty.
  const dots = [...scene.querySelectorAll(".ct-drumdots i")];
  const accents = Array.from(pattern ?? "00000000");
  const updateDots = () => dots.forEach((el, i) => el.classList.toggle("hit", accents[i] === "1"));
  updateDots();
  let nextTime = 0,
    head = -1;
  const sounds = [beatHit(1), beatHit(0)];
  let time = 0,
    source;
  const scheduled = new Map();
  function score(text) {
    if (!source?.layer || text == null) return;
    // On a new hit replace future rim replies with the player's conga.
    // Do not move an attack the audio hardware is already rendering.
    for (const pass of [0, 1]) {
      for (const hit of drumEvents(text)) {
        const k = pass * 16 + hit.step;
        const when = pass * loopSeconds + hit.at / rate;
        const previous = scheduled.get(k);
        if (previous?.open === hit.open || when <= source.time() + 0.018) continue;
        const voice = source.layer(sounds[hit.open], when, hit.gain);
        if (voice) {
          previous?.voice.cancel();
          scheduled.set(k, { open: hit.open, voice });
        }
      }
    }
  }
  function begin(audioTrack) {
    source = audioTrack;
    score(pattern);
  }
  drum.onclick = () => {
    const t = source ? Math.min(time + 0.11, Math.max(0, source.time())) : time;
    if (done || t < nextTime) return;
    nextTime = t + 0.088;
    const anchor = (t >= loopSeconds ? loopSeconds : 0) + pickup;
    const grid = beat / 2;
    if (audio.enabled) audio.sample(sounds[1], rate, 1.15);
    if (!s.reduced) {
      const sparks = scene.appendChild(document.createElement("i"));
      sparks.className = "ct-ripple";
      const fx = sparks.animate(
        [
          { transform: "scale(.38)", opacity: 0.98 },
          { transform: "scale(1.16)", opacity: 0 },
        ],
        { duration: 480 },
      );
      fx.onfinish = () => sparks.remove();
    }
    const position = Math.round(Math.max(0, t - anchor) / grid) % 8;
    accents[position] = "1";
    const next = accents.join("");
    score(next);
    updateDots();
    onHit(next);
    dots[position].classList.add("mine");
  };
  // The visible bird is an extended touch surface for the same beat
  // button. The keyboard target, live grid and recorded bar stay shared.
  scene.querySelector(".ct-biti").onclick = drum.onclick;
  function update(t) {
    time = t;
    const { part, slot, q } = phraseAt(t);
    if (part !== last) {
      last = part;
      scene.dataset.part = part;
      ring(
        canvas,
        pcm.subarray(
          Math.min(pcm.length - 1, Math.round((part === 0 ? 0 : part === 1 ? 4 * beat : loopSeconds) * rate)),
        ),
        parts[part],
      );
      const seq = parts[part].map((n) => labels[n] ?? "·").join(" ");
      tag.innerHTML = icon("note") + titles[part] + " · " + seq;
      if (part === 2) {
        release = reward(scene.querySelector("img"), s);
        celebrate(drum, s, false);
      }
    }
    const eighth = q < 0 || q >= 8 ? -1 : Math.floor(q * 2) % 8;
    if (head !== eighth) {
      head = eighth;
      dots.forEach((el, i) => el.classList.toggle("now", head === i));
    }
    if (old !== slot) {
      old = slot;
      voices.forEach((el, i) =>
        el.classList.toggle("lit", (part === i || part === 2) && slot >= 0 && parts[i][slot] !== null),
      );
    }
    return { current: slot, progress: q, word: parts[part] };
  }
  function close() {
    if (done) return;
    done = true;
    scheduled.clear();
    release();
    const returnFocus = document.activeElement === drum;
    scene.remove();
    stage.classList.remove("ct-live-duet");
    if (returnFocus) stage.closest(".ct")?.querySelector("[data-do=ct-play]")?.focus({ preventScroll: true });
  }
  return { pcm, begin, update, close };
}
