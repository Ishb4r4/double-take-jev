import { loopSeconds } from "../src/music.mjs";
import { cutLineup, addVoice, bits, trioSpots } from "../src/duet.mjs";
import { audibleRows } from "../src/trace.mjs";
import { pictureNames } from "./match.js";

// Bind the discs in the actual last scene to the same human choices as
// Duet. No hitbox over the native scrubber, captions or audio controls.
// An unheard or undecodable ending never gets an automatic answer.
export function filmVote(main, s, leave) {
  const { tr, report } = s;
  const q = (sel) => main.querySelector(sel);
  const video = q("video"),
    screen = q(".fm-screen"),
    display = q(".fm-display");
  const title = q(".fm-board h2"),
    subtitle = q(".fm-lede");
  const original = [title.innerHTML, subtitle.innerHTML];
  const prompt = [
    tr("Sua <em>vez.</em>", "Your <em>turn.</em>"),
    tr(
      "Toque em A, B ou C no filme para completar o dueto.",
      "Tap A, B or C in the film to finish the duet.",
    ),
  ];
  const box = document.createElement("div");
  box.className = "fm-ballot";
  box.hidden = true;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", tr("Escolha o logo da TypeSafe", "Pick the TypeSafe logo"));
  screen.append(box);
  let last,
    choices,
    ended = false,
    active = false;
  const show = () =>
    !!last &&
    !ended &&
    !video.hidden &&
    !video.seeking &&
    video.readyState >= 2 &&
    video.currentTime >= 3 * loopSeconds &&
    q(".fm-still").hidden &&
    q(".th-result").hidden;
  function update() {
    const on = show();
    if (active === on) return;
    active = on;
    if (!active && box.contains(document.activeElement)) {
      (display.classList.contains("fm-wide") ? q(".th-toggle") : q('[data-do="film-see3"]')).focus({
        preventScroll: true,
      });
    }
    box.hidden = !active;
    const text = on ? prompt : original;
    title.innerHTML = text[0];
    subtitle.innerHTML = text[1];
  }
  const observe = new MutationObserver(update);
  for (const el of [q(".fm-still"), q(".th-result"), video])
    observe.observe(el, { attributes: true, attributeFilter: ["hidden"] });
  const events = ["playing", "seeking", "seeked", "timeupdate", "pause", "ended", "loadeddata", "emptied"];
  for (const name of events) video.addEventListener(name, update);
  function play(i) {
    if (!show()) return;
    const disc = choices[i],
      word = addVoice(last.word, disc);
    ended = true;
    leave();
    s.navigate("cut", {
      base: last.word.slice(),
      cuts: bits(last.word),
      via: "film",
      attempts: [disc.id],
      chosen: { id: disc.id, word },
      perform: true,
    });
  }
  return {
    bind(phrase) {
      const rows = audibleRows(phrase);
      if (rows.length !== 3) return;
      last = phrase;
      choices = cutLineup(last.seed, last.word, rows);
      const { names } = pictureNames(report, tr);
      box.replaceChildren();
      trioSpots.forEach(({ x, y, r }, i) => {
        const b = document.createElement("button"),
          letter = "ABC"[i];
        b.type = "button";
        b.className = "fm-pick";
        b.style.left = (x / 1080) * 100 + "%";
        b.style.top = ((y - r - 11) / 1350) * 100 + "%";
        b.style.width = ((2 * r + 37) / 1080) * 100 + "%";
        b.style.height = ((r * 2.23 + 26) / 1350) * 100 + "%";
        b.setAttribute("aria-keyshortcuts", letter);
        b.setAttribute("aria-label", letter + " · " + names[choices[i].id]);
        b.onclick = () => play(i);
        box.append(b);
      });
      update();
    },
    key(e) {
      if (!show() || !/^[a-c]$/i.test(e.key) || e.target.closest("textarea,select")) return false;
      e.preventDefault();
      play("ABC".indexOf(e.key.toUpperCase()));
      return true;
    },
    close() {
      ended = true;
      observe.disconnect();
      for (const name of events) video.removeEventListener(name, update);
    },
  };
}
