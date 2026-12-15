import { TypeSafeClient, image, choice, box, noul } from "@typesafe-ai/sdk";
import { readBox, labels } from "./code.mjs";

// Jev sees one shared state. Each Choice has its OWN three strips as
// image-valued criteria. Questions don't consume one another's answers.
export function questionSet(assets) {
  const questions = {};
  for (let i = 1; i <= 4; i++) {
    const strips = Object.fromEntries(labels.map((label) => [label, image(assets["r" + i + label])]));
    questions["row" + i] = choice(
      "Which of the three strips contains the exact symbol in `target`? Match its angular outline and the small cube inside it. Ignore size and blur.",
      strips,
    );
  }
  questions.where = box(
    "The single pink symbol in `atlas` that matches `target`, two angular interlocking links around a small cube. Bound only that symbol.",
  );
  questions.present = noul(
    "Does the 3 × 3 image `atlas` include the symbol shown in `target`? A different pink geometric symbol is not a match.",
  );
  return {
    model: "jev-preview",
    state: { target: image(assets.target), atlas: image(assets.atlas) },
    questions,
  };
}

export async function askJev(assets, transport = {}) {
  const client = new TypeSafeClient({
    ...transport,
    baseURL: "https://api.typesafe.ai",
    timeout: 60_000,
    retry: { maxRetries: 0 },
    logLevel: "off",
    defaultHeaders: { "TypeSafe-Danger-Zone-Images": "true" },
  });
  const { data, requestId } = await client.systemOne(questionSet(assets)).withResponse();
  return { model: data.model, usage: data.usage, requestId: requestId ?? null, answers: data.answers };
}

const probability = (v) => Number.isFinite(v) && v >= 0 && v <= 1;

// The SDK reports confidence and per-label probabilities separately.
// Neither decides the row. If supplied, each must be plausible on its
// own. Allow three probabilities independently rounded to hundredths.
function validateChoice(reply) {
  if ("confidence" in reply && !probability(reply.confidence)) throw Error("Invalid Choice confidence");
  if (!("probabilities" in reply)) return;
  const p = reply.probabilities;
  if (
    !p ||
    typeof p !== "object" ||
    Array.isArray(p) ||
    Object.keys(p).length !== labels.length ||
    !labels.every((key) => Object.hasOwn(p, key) && probability(p[key]) && p[key] <= p[reply.choice]) ||
    Math.abs(labels.reduce((sum, key) => sum + p[key], 0) - 1) > 0.015 + Number.EPSILON
  )
    throw Error("Inconsistent Choice probabilities");
}

export function readJev(evidence, deck) {
  const { answers: a, model } = evidence;
  if (typeof model !== "string" || !model.startsWith("jev-") || !a) throw Error("Invalid model response");
  const rows = [1, 2, 3, 4].map((i) => {
    const reply = a["row" + i],
      v = labels.indexOf(reply?.choice);
    if (reply?.type !== "choice" || v === -1) throw Error("Invalid Choice response");
    validateChoice(reply);
    return v;
  });
  const p = a.present?.noul;
  if (
    a.where?.type !== "box" ||
    a.present?.type !== "noul" ||
    !probability(p) ||
    (a.where.confidence != null && !probability(a.where.confidence))
  )
    throw Error("Invalid Box or Noul response");
  return { rows, spatial: readBox(a.where.box, deck.atlas), present: p > 0.5 };
}

// A stable, human-readable description of the logical request. Multipart
// boundaries and transient asset UUIDs are intentionally omitted.
export function describe(assets) {
  const { model, questions } = questionSet(assets);
  const inputs = Object.fromEntries(
    Object.entries(questions).map(([name, q]) => [
      name,
      {
        type: q.type,
        instructions: q.instructions,
        ...(q.type === "choice"
          ? { criteria: Object.fromEntries(labels.map((k) => [k, "plates/r" + name.at(-1) + k + ".png"])) }
          : {}),
      },
    ]),
  );
  return { model, state: { target: "plates/target.png", atlas: "plates/atlas.png" }, questions: inputs };
}
