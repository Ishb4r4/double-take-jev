import { deal, decode } from "../src/code.mjs";
import { glass } from "./glass.js";

// A puzzle consists solely of a deal and four choices. A lightweight checksum
// catches copy mistakes; this is an encoding, not a secret or an identity.
const checksum = (text) =>
  [...text]
    .reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 1291, 17)
    .toString(36)
    .padStart(2, "0");
export function ticket({ seed, answers }) {
  const value = (seed * 81 + parseInt(answers.join(""), 3)).toString(36);
  return "lie-" + value + "-" + checksum(value);
}
export function parseTicket(text) {
  if (text.length > 15) return null;
  const match = /^lie-([0-9a-z]{1,8})-([0-9a-z]{2})$/.exec(text);
  if (!match || checksum(match[1]) !== match[2]) return null;
  const n = parseInt(match[1], 36),
    seed = Math.floor(n / 81);
  if (seed > 0xffffffff) return null;
  const answers = Array.from((n % 81).toString(3).padStart(4, "0"), Number);
  if (decode(deal(seed).rounds, answers).corrected === null) return null;
  return { seed, answers };
}
export async function sharePuzzle(s, invite, link) {
  const { tr, download, photo, report } = s;
  const status = document.querySelector("[data-friend-status]");
  const show = (msg) => {
    if (status) status.textContent = msg;
  };
  if (link && s.canLink) {
    const uri = location.origin + location.pathname + "#" + ticket(invite);
    try {
      await navigator.clipboard.writeText(uri);
      show(tr("Link copiado.", "Link copied."));
    } catch {
      if (status) {
        const field = document.createElement("input");
        field.readOnly = true;
        field.value = uri;
        status.replaceChildren(field);
        field.select();
      }
    }
    return;
  }
  const pieces = glass(photo, report.candidates);
  const icons = pieces.map(({ url }) => {
    const img = new Image();
    img.src = url;
    return img;
  });
  try {
    await Promise.all([document.fonts.ready, ...icons.map((i) => i.decode())]);
    if (!status?.isConnected) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d"),
      pink = "#ff4c9a",
      lime = "#dcff81",
      white = "#fbf9fe";
    function text(label, x, y, size, color = white, mono = false, align = "left") {
      ctx.fillStyle = color;
      ctx.font = (mono ? "500 " : "675 ") + size + "px " + (mono ? "Plex" : "Tight");
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, y, 940);
    }
    const g = ctx.createRadialGradient(930, 0, 0, 930, 0, 1000);
    g.addColorStop(0, "#581137");
    g.addColorStop(1, "#09080c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1080, 1350);
    text("» Double Take", 64, 69, 48);
    text(tr("DESAFIO DE AMIGO", "FRIEND CHALLENGE"), 1010, 68, 24, lime, true, "right");
    text(tr("Menti uma vez.", "I lied once."), 60, 197, 119, pink);
    text(tr("Um símbolo aparece em três rodadas.", "One symbol appears in three rounds."), 66, 307, 46);
    const { rounds } = deal(invite.seed);
    rounds.forEach((rows, i) => {
      const y = 391 + i * 208;
      ctx.fillStyle = "#1b1520";
      ctx.strokeStyle = "#473745";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(65, y, 950, 187, 28);
      ctx.fill();
      ctx.stroke();
      text("0" + (i + 1), 123, y + 95, 46, "#cdc0d1", true);
      ctx.fillStyle = "#443543";
      ctx.fillRect(225, y + 27, 2, 134);
      rows[invite.answers[i]].forEach((id, j) => {
        const x = 365 + j * 251;
        ctx.save();
        ctx.shadowColor = "rgb(" + pieces[id].tone + " / .52)";
        ctx.shadowBlur = 33;
        ctx.drawImage(icons[id], x - 69, y + 4, 138, 138);
        ctx.restore();
        text("0" + (id + 1), x, y + 155, 31, white, true, "center");
      });
    });
    text(
      tr("Qual é o símbolo? Em qual rodada menti?", "Which symbol? Which round was the lie?"),
      66,
      1274,
      48,
      lime,
    );
    download("Double-Take-" + ticket(invite) + ".png", canvas);
    show(tr("Imagem sem a resposta.", "Image without the answer."));
  } catch {
    show(tr("Não foi possível salvar. Passe o aparelho.", "Can’t save. Pass the device instead."));
  }
}
