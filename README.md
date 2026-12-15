# Double Take

**Pick a symbol. Lie once. Four letters give away both the symbol and the lie.**

I turned [Zach’s hidden TypeSafe logo challenge](https://x.com/prodnotgod/status/2132626327610278035) into a game you and Jev can play by the same rules. One wrong row is recoverable. A separate check can veto the answer.

[Play online](https://ishb4r4.github.io/double-take-jev/?lang=en) · [Português](LEIA-ME.md) · [Inspect the sample](example/receipt.json) · [See the questions](example/request.json)

![Result and mode for the included run](example/entry.png)

## Try it

Open **index.html** from the extracted folder. Everything runs offline. If you’re reading this on GitHub, download and extract the ZIP first. The HTML includes the image, fonts and renderers.

- **You vs Jev** gives you the four original sets of three strips, then asks you to mark one of nine tiles. Try A/B/C and 1–9 on the keyboard. The five points represent four row choices and the spatial cell. Jev supplied a Box, mapped to its cell. Presence and pixel checks remain separate. No model latency or human speed comparison is implied. The interactive simulator starts with the correct code. Flip two different letters to see the decoded crop jump and the independent position check veto it.
- **Daily case** reverses the roles. Find the only symbol that occurs three times, then mark the round where it’s missing. A fresh case is derived from the UTC date. Two hints and mistakes cost stars. After solving, try another board or **Memory**, which shows one strip at a time. Keyboard shortcuts are 1–9 for symbols, A–D for rounds and Enter to check.
- **Lie to me** lets you secretly choose one of nine symbols. Answer four times with A, B or C. You may lie in one round. A single mismatch unlocks **Challenge a friend**. Pass your device, save the four clues as an image or copy a link on the hosted site. The other person solves your actual four choices. If the guess seems wrong, select **Wrong symbol?** and identify your intended symbol to see all disagreements.
- **Privacy**. Classic progress is local to the tab. The daily case uses local storage and still works if storage is blocked. A friend link encodes only the shuffle seed and four answers in its fragment. Anyone with it can reconstruct the solution. It contains no name, account or device identifier. Sharing is manual.
- **Watch hunt** replays the saved run slowly. Drag the timeline to inspect the elimination, lineups and final crop.
- **View proof** shows the recorded answers. Change a letter, then two. Compare the decoded symbol against the position check.
- **Inspect all 14 images** opens the actual PNG inputs. Hide highlights to try the four Choices yourself, then use the arrow keys to reach the atlas. A Jev replay overlays the returned Box. Local vision outlines the cell matching the pixel check. **Save ZIP** exports all 14 PNGs plus the question plan, evidence and receipt. SHA-256 checks the images against the receipt when Web Crypto is available.
- **Lab** runs the local detector again in your browser. Move, erase or clone the logo. The scene generator knows the location. The detector receives only pixels, a reference and a shuffle seed.
- **X code** decodes replies to the audience film. Choose **Save the picture challenge** to export the same four rounds as a single playable, 1600 × 2000 image. Everyone can reply with four letters. The normal game uses fresh layouts.
- **Original image** lets you search with a magnifying glass. Use the arrow keys, Shift for a larger step and Enter to check.

The word next to the green dot identifies the run. A **Local vision** file uses zero API calls. A **Jev replay** uses saved model output. Loading the page never sends a request to TypeSafe.

## Run with Jev

Use Node.js 22.12+ or 24. Put your [TypeSafe](https://console.typesafe.ai/) API key in the environment variable `TYPESAFE_API_KEY` or in a private, untracked `.env` file in the project root. Then run these commands in the extracted folder.

```sh
npm ci
npm start
```

This sends **one** `systemOne` request to `jev-preview` with the image opt-in header and retries disabled. The model gets the reference, a shuffled 3×3 atlas and twelve image strips. No original coordinates, rarity scores or local answers go into the request. Usage may be billable under your TypeSafe plan.

| Jev question | Count | Role |
| --- | ---: | --- |
| Choice | 4 | Pick the strip containing the mark. Each option is an image of three symbols. |
| Box | 1 | Locate the mark in a separately shuffled atlas. |
| Noul | 1 | Check presence. A Box alone has no “absent” result. |

See [the Jev request](src/jev.mjs) and [the decoder](src/code.mjs). The four Choices select the candidate. The Box must map to the same candidate, and the Noul value must exceed 0.5. The local image check can reject a selection but never substitutes an answer in Jev mode. The six judgments share a request and may make correlated errors.

A successful run writes a new `run-jev-…` folder with the replay, annotated image, share card, saved response, question plan, image plates and receipt. It also prepares **Double-Take-Jev.zip** and **reply.txt** for review. It never posts anything. The ZIP uses a source-file allowlist and excludes your environment, installed packages, other runs and logs.

If a reading is missing, malformed, ambiguous or contradictory, the process exits with an error. Inspect the saved plates and any returned evidence in the new directory. An API failure never switches to local vision.

## Why a single wrong row is recoverable

Give each finalist a distinct point `(x, y)` in a 3×3 grid. Compute four row numbers modulo 3.

```text
x, y, x + y, x − y
```

Two points agree in exactly one of these four positions. Their codewords differ in three. Changing one answer leaves the correct word at distance one and every other word at distance two or more. Permuting rows, questions and positions within a row preserves that property.

This is the ternary **[4, 2, 3] Hamming code**. Each of the nine symbols owns its correct word and eight single-error words. Together these cover all 81 possible replies. Every reply decodes, so the code alone cannot detect absence or reliably handle two mistakes. That is why the hunt also checks the image. The player’s private choice has no external verifier.

## What the pixels do

1. Extract the red channel. Link bright runs across gaps of one pixel. Keep components spanning 15–32 pixels per axis. These settings are for the original 1671×941 JPEG.
2. Center each silhouette in 32 packed rows. Compare it with its closest neighbor by Dice distance, pruning pairs that cannot improve the exact score. Keep the nine most unusual shapes. The rarest shape in the original is a decoy.
3. In local mode only, compare the binary silhouettes with the official mark to pick a row per round. These four scores share the same shape data. They are not independent trials.
4. Cross-check the selected crop by normalized correlation against the official strokes over all retained components. Accept if the top score is at least 0.63, beats the next by at least 0.14 and identifies the same crop. These are puzzle-specific thresholds. Correlation is a similarity measure, not a probability.

The logo’s coordinates use the top left of the original JPEG. The measured crop starts at **(1176, 599)** and spans **21×30 pixels**. Those values are regression expectations only. Neither reader uses a stored answer to choose the location.

## Reproduce and test

```sh
npm run verify -- example
npm run build
npm test
npm run gauntlet
npm run test:plus
npm run bench
npm run test:ui
npm run preview
```

- Verification regenerates the plates, hashes the inputs, recomputes the decisions and checks the saved evidence, questions and mapping. It does not authenticate a remote response or call a model. Use the locked dependency versions. Different native image encoders may change a plate’s bytes.
- The demo creates a fresh local run. Use `npm run demo -- --seed 901` for a fixed shuffle. `npm run build` validates the saved example and rebuilds the offline player, the hosted page, its lazy-loaded archive and the distribution ZIP. No key is needed. Keep the root, assets and example together. `npm run gauntlet` specifically pins the submitted Jev fixture and exercises 4,096 decks. `npm run test:plus` adds hosted and offline browser tests, corruption and recovery, invitations and 140 layout checks.
- Unit tests include 1,000 deals × 81 answer words, two-error conflicts, moved and missing targets, clones, recompression, brightness changes and mock HTTP tests using the real SDK. They do not measure Jev accuracy.
- [The transport test](test/plates.test.mjs) intercepts the default SDK upload in memory and decompresses it. A separate reader sees only the multipart image references and PNGs. It compares foreground masks with Jaccard similarity, locates the target in the atlas and reconstructs all four answers across four shuffles. This catches scrambled criteria, duplicate or missing crops and changes between the in-app archive and the wire format.
- The benchmark alternates the original and optimized prefilter for 30 measured iterations after five warm-ups. Both must return identical bounding boxes, areas and distances. It excludes image decoding, file output and network time.
- UI checks need Chromium. Use `CHROMIUM_PATH` if it is outside the usual locations. They cover eight views at 16 viewport sizes in Portuguese and English, the video decoder, input controls, downloads, direct links and playback. The tests compare all 17 files in the exported evidence archive with the originals.
- Preview serves only the self-contained file at [localhost](http://127.0.0.1:3000). Pass a run directory with `npm run preview -- run-jev-…`.

## Make the films

The optional renderer needs Chromium, FFmpeg with libx264 and the development dependencies. Both cuts include original synthesized stereo music. Replace `example` with a verified run folder to render that specific run.

```sh
npm run movie -- hunt example media render
npm run movie -- play example media render
```

Append `pt` after `render` to make a Brazilian Portuguese version. The hunt cut includes a deliberate letter change to demonstrate error correction. That illustration is separate from the recorded model answers. The play cut uses the fixed public deal in [video-code.js](web/video-code.js). For example, `CABC` reveals symbol 02 and a lie in round 3.

## Sources and scope

- [Original puzzle by Zach](https://pbs.twimg.com/media/HZicDELakAAsa1W.jpg?name=orig) and [TypeSafe’s favicon](https://framerusercontent.com/images/aNFzSFxM4fjICmnibw7npfZjcQ.png) are included as challenge inputs. The logo belongs to TypeSafe. This is an independent challenge entry.
- [Images](https://docs.typesafe.ai/images) · [Box](https://docs.typesafe.ai/primitives/box) · [TypeSafe JS SDK](https://www.npmjs.com/package/@typesafe-ai/sdk)
- The cover mesh follows the reference icon. The game pieces are colored reliefs of the nine crops. Jev sees the original pink crops. Font licenses for Inter Tight and IBM Plex Mono are included in the HTML.
