# Double Take 5.0 · Can you hear the logo?

**[Play the final scene](https://ishb4r4.github.io/double-take-jev/?lang=en#cut-124)** · [Cut the film](https://ishb4r4.github.io/double-take-jev/?lang=en#film) · [Check a file](https://ishb4r4.github.io/double-take-jev/example/Receiver.html?lang=en) · [Recorded run](example/evidence.json) · [Português](LEIA-ME.md)

[![Biti at the turntable. The score on the left shows rest, rest, B, rest. Eight dots carry the rhythm. Open this whole image in Remix to play it.](assets/cover.jpg)](https://ishb4r4.github.io/double-take-jev/?lang=en#cut-124-bb2)

[Zach’s challenge](https://x.com/prodnotgod/status/2132626327610278035) was to find the TypeSafe logo using Jev. My code reduced 1,430 pink shapes to nine. **One Jev request** gave me four row choices, a box and a presence check. I turned the four choices into a melody. The film plays it, the editor lets you erase it, and the audience gets the last note.

### Try the trick in a minute

1. **[Pick a record](https://ishb4r4.github.io/double-take-jev/?lang=en#cut-124)**. One lead note fits three shapes. Tap A, B or C to add your note. Use **See reference** if you need the original mark. The game reads the resulting pair and checks the crop. Sound is optional.
2. **Make a duet.** After a match, choose **Play duet** and tap along with Biti. The first two solos become a duet. Save the 8.64-second WAV to keep both voices. **Pass it on** sends only the second solo and your rhythm in a fresh 4.32-second invitation.
3. **[Break the film](https://ishb4r4.github.io/double-take-jev/?lang=en#film)**. Mute any two beats, including the drums. Save that WAV. [Open the independent receiver](https://ishb4r4.github.io/double-take-jev/example/Receiver.html?lang=en) and load the file. It proposes one crop before you ask it to check the reference. Mute a third beat in the editor and choose **See why**.

**The cover plays too.** Save [the whole JPEG](assets/cover.jpg). In [Remix](https://ishb4r4.github.io/double-take-jev/?lang=en#mix) choose **Open GIF, WAV…**. The four keys, eight dots and sixteen bars bring back the last scene with a beat. Try a friend's PNG or GIF. The picture itself is silent. Remix synthesizes what it reads from its pixels. Change the rhythm and export your own. Each handoff rotates to a different trio, returning to the first one after four turns.

### What the film actually does

[English MP4](assets/duet-en.mp4) · [Portuguese MP4](assets/duet-pt.mp4) · [Interactive editor](https://ishb4r4.github.io/double-take-jev/?lang=en#film) · [Playable note map under Rules](https://ishb4r4.github.io/double-take-jev/?lang=en#cut)

| Time | What you hear | What the reader can do |
| --- | --- | --- |
| 0.00 s | Four rows from the saved run | Propose one crop |
| 4.32 s | Beats 2 and 4 go silent in both repeats | Recover the shuffle, propose the same crop and pass the pixel check |
| 8.64 s | The first surviving note changes | Propose a different crop. The reference vetoes it |
| 12.96 s | The backing returns with only one lead note | Recover the shuffle and present three candidates. You choose |

In the editor, **tap a disc right in the final frame** or press A, B or C. The game turns the disc into a note. Before the full photo arrives, a short audio reading and a contact sheet of all nine shapes can already power a human ballot. A proposed location still requires the full photo.

**Two different kinds of silence matter.** In [Duet](src/cut.mjs), only the melody drops out. The sixteen chimes still describe the shuffle. In the [film editor](src/mosaic.mjs), a mute erases the entire beat in both repeats. With only two beats left, spare chimes let the reader reconstruct the missing ones. With one whole beat left, even the shuffle can be ambiguous. [See the construction](src/twins.mjs) of nine solutions from different deals that yield exactly the same surviving samples.

The editor decodes the MP4 itself on supported browsers. A two-beat edit replaces **46,080 of 103,680 samples** at 24 kHz with zero and leaves every other sample unchanged. Lossy video codecs can introduce small residuals. Download the WAV to inspect a literal zero. If the film is unavailable, the editor labels its locally recreated audio.

**Swap soloist** reads a frame at 3.60 s and matches the nine discs to all 36 tiles in the twelve [original Jev strips](example/plates/). Choose another disc and see which three answers would have to change. Compare the film's opening with the local simulation. The saved answer stays intact. The frame reader expects this film's layout.

## Reproduce the result

Use Node.js 22.12+ and the lockfile. These commands run locally without any API key. FFmpeg is needed for MP4 or MP3 input.

```sh
npm ci
npm run verify -- example
npm run jury
node scripts/jury.mjs A-B-
node scripts/jury.mjs B-B-
node scripts/jury.mjs --B-
npm run listen -- example/Cut-Two.wav --reference ref.png
npm run listen -- assets/duet-en.mp4 --bare
npm run listen -- assets/duet-en.mp4 --reference ref.png
```

- [jury.mjs](scripts/jury.mjs) uses Sharp, the original photo, the atlas, the twelve strips and the letters you supply. It matches the 36 tiles, tests all 54 two-row intersections and performs its own flood fill. It imports none of the game code. A dash means an erased answer. A conflict or tie produces no proposal.
- [The signal reader](src/trace.mjs) takes the other route. It gets the photo and the WAV. It recovers a shuffle and pitches without the saved answer, coordinates or deck. A separate reference check can only confirm or veto a proposal.
- [The independent HTML receiver](example/Receiver.html) can read the original MP4, an exported scene, a two-voice WAV, an invitation or an older album. Use **Open clip**. When a whole film has a readable soundtrack, it presents four separate results. The microphone experiment covers short Duet and Remix tracks. Choose a file for a full movie, an album or a duet performance.

## Play offline

Get the [source ZIP](https://github.com/Ishb4r4/double-take-jev/archive/refs/heads/main.zip) and extract it. Open `example/Double-Take.html` or `example/Receiver.html` directly. The smaller game has a local editor soundtrack. To include both movies in a single file, go to **ⓘ → Include both films → Save game + films** on the hosted game. The download is assembled on your device after checking all three files against this release. Alternatively run `npm run portable` and open `media/Double-Take-5.html`. No account, key or installation is required to play a saved HTML file.

| More games | What to try |
| --- | --- |
| [Hidden track](https://ishb4r4.github.io/double-take-jev/?lang=en#dig) | Pick a disc with keys 1–9 or touch. Use Biti's two free hints or play by ear. A winning duet plays your version first and then the repair. |
| [Biti Live](https://ishb4r4.github.io/double-take-jev/?lang=en#show) | Nine records in 39 seconds. Tap, click or press Space as the pink and white rings meet to change the note on the live mix. P pauses. In **Untimed**, compare two rows and pick one difference with 1–4. |
| [Remix](https://ishb4r4.github.io/double-take-jev/?lang=en#mix) | Turn the disc or press 1–4, save your WAV and reload it. Open a friend's score card, a puzzle GIF or a supported video. |
| [Echo](https://ishb4r4.github.io/double-take-jev/?lang=en#echo) | Repeat the notes with A/B/C. Play by ear, use lights, or slow down. Your own nine performances become an album. |
| [You vs Jev](https://ishb4r4.github.io/double-take-jev/?lang=en#match) | Pick four strips and one spatial cell from the original images. Play your choices as music. Five points compare answers, never model speed. |

**Send a playable postcard.** After a show, save your card. A friend opens the entire image in Remix or Biti Live → Enter pass. The colored letters, centres, bars and wristband restore the playlist, timing mode and your score. An ordinary challenge card opens a record hunt. No sign-in. There is no server-side score validation. A guest pass is for friendly play.

### Read the sound without the game

For the older nine-record puzzle, open `example/Receiver.html` and choose `example/Hidden-Tracks.wav`. This separate reader gets the challenge photo and reference, with **no saved Jev reply, seed, deck, solution, coordinates or soundtrack** embedded. It proposes a location before you ask for the reference check. The browser version can also read a score card. Audio-only verification from the terminal uses Node.js 22.12+ and the checked-in lockfile.

```sh
npm ci
npm run listen -- example/Hidden-Tracks.wav --bare
npm run listen -- example/Hidden-Tracks.wav
npm run listen -- example/One-Wrong-Note.wav
```

Rename the recording or strip container metadata. The decoder uses the PCM samples. For MP3 or MP4, install FFmpeg and pass that filename to `npm run listen --`. The accompanying [one-note clip](example/One-Wrong-Note.wav) contains a single lead. The [nine-record WAV](example/Hidden-Tracks.wav) adds the bass line and an arrangement of **Voo Duplo**. Saving the album preserves its intentional slips, even if you corrected them live.

<details>
<summary>See the solution, evidence and a counterexample</summary>

The saved run of `jev-1.14.0` answered **A A B A**, all four correct. The Noul value was 0.76 and the Box confidence was 0.86. The selected symbol is 02. My code introduced the errors. Track **07** has A A C A. Three rows still intersect at symbol 02. Its crop starts at **(1176, 599)** and measures 21 × 30 in the supplied 1671 × 941 JPEG. With **C A C A**, two answers have changed and the code points to a different symbol. The position and image checks reject that guess.

[Receipt](example/receipt.json) · [Model output](example/evidence.json) · [Question plan](example/request.json) · [14 original input plates](example/plates/) · [Result image](example/entry.png)

</details>

### Where the information lives

1. [The composer](src/music.mjs) plays two pickup bells. The lead plays four notes twice. A, B and C are A4, B4 and C5. Each note is a row choice. For the album the four recorded choices repeat one octave below. The other eight leads and the one-note variations are made locally.
2. [Sixteen chimes](src/chimes.mjs) play the public 32-bit shuffle seed with a CRC-8 in base six. Their heights appear as violet bars on the printed score. They carry neither a symbol number nor a pixel location. A checksum detects many mistakes but offers no authentication.
3. [The listener](src/listen.mjs) measures candidate frequencies in Hann windows, checks that each lead repeats, and looks for a consistent low line across 18 repetitions. [The blind search](src/blind.mjs) reruns segmentation on the original image, reconstructs the shuffle, and decodes the words. Only the explicit image check uses the reference to confirm the proposed crop. A different image can reorder or remove the finalists.
4. [The live mix](src/flight.mjs) adds an original arrangement of synthesized strings, keys, brass, bass, hand percussion and bird calls. Two takes share one audio clock. A hit crossfades into the local correction until the next record. Scores are 100 per hit plus 10 within 86 ms. The outer window is ±215 ms. Device latency can affect timing.
5. [The printed card](src/print.mjs) doubles as a score. In a [challenge pass](src/guest.mjs) the nine centres record a miss, hit or perfect. The first stripe selects the mode and seven more check the score and album together. A damaged guest pass can still be readable as a plain puzzle.

The web reader accepts clips up to 20 MiB and 60 seconds. Browser codec support varies. A silent video can be read from a whole 4:5 score at its beginning or end. A still image alone cannot establish what sound was played. **Listen to another device** requests a microphone only on demand in a supported secure context, stops within 15 seconds and processes samples on the device. One record can identify a candidate. Use the full file for the two-voice album test.

### More games and evidence

- **Daily** reverses the roles. Find the only symbol that occurs three times, then mark the round where it’s missing. A fresh case is derived from the UTC date. Two hints and mistakes cost stars. After solving, try another board or **Memory**, which shows one strip at a time. Keyboard shortcuts are 1–9 for symbols, A–D for rounds and Enter to check.
- **Lie to me** lets you secretly choose one of nine symbols. Answer four times with A, B or C. You may lie in one round. A single mismatch unlocks **Challenge a friend**. Pass your device, save the four clues as an image or copy a link on the hosted site. The other person solves your actual four choices. If the guess seems wrong, select **Wrong symbol?** and identify your intended symbol to see all disagreements.
- **Privacy**. A device can remember daily results, progress and personal bests if local storage is available. A classic link contains the seed and four choices. A music link contains the album and optionally the guest score. Anyone with an invite can reconstruct the puzzle. No account, name or device identifier is included. Sharing is manual.
- **Replay** replays the saved run slowly. Drag the timeline to inspect the elimination, lineups and final crop.
- **View proof** shows the recorded answers. Change a letter, then two. Compare the decoded symbol against the position check.
- **Inspect all 14 images** opens the actual PNG inputs. Hide highlights to try the four Choices yourself, then use the arrow keys to reach the atlas. A Jev replay overlays the returned Box. Local vision outlines the cell matching the pixel check. **Save ZIP** exports all 14 PNGs plus the question plan, evidence and receipt. SHA-256 checks the images against the receipt when Web Crypto is available.
- **Lab** runs the local detector again in your browser. Move, erase or clone the logo. The scene generator knows the location. The detector receives only pixels, a reference and a shuffle seed.
- **3.0 code** decodes replies to the audience film. Choose **Save the picture challenge** to export the same four rounds as a single playable, 1600 × 2000 image. Everyone can reply with four letters. The normal game uses fresh layouts.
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

A successful run writes a new `run-jev-…` folder with the replay, annotated image, share card, saved response, question plan, image plates and receipt. It also prepares **Double-Take-Jev.zip** for review. It never posts anything. The ZIP uses a source-file allowlist and excludes your environment, installed packages, other runs and logs.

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
4. Cross-check the selected crop by normalized correlation against the official strokes over all retained components. Accept if the top score is at least 0.63, beats the next by at least 0.14 and identifies the same crop. These are puzzle-specific thresholds. Correlation measures visual similarity.

For a registered copy of the board, the [alignment step](src/align.mjs) also searches for the exact binary masks of unmatched finalists. This can recover a crop touching its neighbours. Ties remain ambiguous. A separate [duplicate check](src/optics.mjs) tests for copies at nearby scales, including copies too large to be individual components. This check can veto a proposal. It cannot propose a replacement. These puzzle-specific tests do not guarantee recovery after arbitrary transformations.

The logo’s coordinates use the top left of the original JPEG. The measured crop starts at **(1176, 599)** and spans **21×30 pixels**. Those values serve as regression expectations. The player replays the saved run. The standalone receiver reconstructs the location from the media and image.

## Reproduce and test

```sh
npm ci
npm run verify -- example
npm run demo -- --seed 901
npm run build
npm test
npm run gauntlet
npm run test:boards
npm run preview
```

- Verification regenerates the plates, hashes the inputs and checks the saved evidence against the question plan. This is a consistency check. It cannot authenticate a remote service. Keep the locked dependency versions. A different native encoder can change PNG bytes.
- `demo` creates a fresh **local** vision run. `build` verifies the recorded example and rebuilds the portable player, independent reader, three WAVs, web page, lazy-loaded archive and source ZIP. No API call is made. `preview` serves just the game files at [localhost](http://127.0.0.1:3000). Set `PORT` or pass a run directory to preview a different build.
- `npm run check` runs the build, unit and browser tests, exhaustive checks and board experiments. Browser tests need Chromium installed. Set `CHROMIUM_PATH` if necessary. Extra engines use Playwright browser binaries matched to the locked `playwright-core` version. For example, `DT_BROWSER=firefox npm run test:show`. Set `WEBKIT_PATH` for a custom WebKit launcher. An environment that blocks local file URLs cannot run the corresponding offline navigation checks in that engine.
- `npm run gauntlet` checks the submitted run, all 81 words on 4,096 different decks, the independent spatial and presence tests and two-error cases. The [SDK transport test](test/plates.test.mjs) inspects the actual multipart payload in memory without sending it. `npm run bench` compares both prefilters on the same pixels.
- `npm run test:boards` reuses **one recording**. There are 129 fixtures including the original. On 48 cyclic shifts plus 48 JPEG variants, using the old candidate ordering without registration proposed the right location 39 times. With the original puzzle as a baseline, [shape alignment](src/align.mjs) and reference verification recovered all 96 within 2 px per axis and 4 px per dimension. It abstained on all 16 erased and 16 duplicated targets. For this image the direct optical baseline also solved the 96 positives. These are tests of the **local decoder** on variations of one puzzle. They cannot estimate Jev accuracy or generalization. To reproduce registration on a transformed copy, use `npm run listen -- example/Hidden-Tracks.wav --baseline puzzle.jpg --image copy.jpg`.
- `npm run test:media` adds FFmpeg codec tests, simulated room degradations and a synthetic browser microphone source. `DT_REAL=1 npm run test:show` plays a timed 39-second round. `DT_LAYOUT=1 npm run test:show` checks the show at 21 viewport sizes. No real microphone, third-party social transcoder or listener study is implied.
- `npm run test:cards` reads still and animated score images back through the browser. Set `DT_VIDEO_CARD=1` for silent-video conversions. `npm run test:film -- media/Double-Take-EN.mp4` checks five local re-encodes including 240 × 300 with 32 kbps AAC. Some noisy or cropped inputs will fail. Keep the original WAV.

## Make the music and films

Use Chromium, FFmpeg with libx264, libmp3lame and AAC, and the development dependencies. Run `npm run build` first.

```sh
npm run duet -- en render media
npm run duet -- pt render media
npm run duet:web
npm run build
npm run test:movie
npm run portable
npm run test:duet-gif -- media/invites
npm run cover -- media
```

The two masters are 1080 × 1350 and 432 frames at 25 fps. `duet:web` verifies both masters, then writes lighter 720 × 900 editions to `assets/`. The build records the hashes used by the offline download. `npm run test:interactive` also checks the film, evidence, signal reader, animated invites, receipt of both voices, and the A/B/C handoff.

For the 4.0 album, the full film plays all nine records. The short cut carries a single altered phrase amid illustrative music.

```sh
npm run soundtrack -- media
npm run press -- full en render media
npm run press -- pocket pt render media
npm run cover -- media
```

Use `pt` or `en` for the other language. Use `sample` instead of `render` to inspect frames first. The game and reader verify the audible message independently of the filename. The full film also ends with a playable score card.

For the original cuts run `npm run movie -- hunt example media render` or `npm run movie -- play example media render`. Append `pt` for Portuguese. The earlier audience game uses a different deal. A four-letter reply to that game belongs in **3.0 code**.

## Sources and scope

- [Original puzzle by Zach](https://pbs.twimg.com/media/HZicDELakAAsa1W.jpg?name=orig) and [TypeSafe’s favicon](https://framerusercontent.com/images/aNFzSFxM4fjICmnibw7npfZjcQ.png) are included as challenge inputs. The logo belongs to TypeSafe. This is an independent challenge entry.
- [Images](https://docs.typesafe.ai/images) · [Box](https://docs.typesafe.ai/primitives/box) · [TypeSafe JS SDK](https://www.npmjs.com/package/@typesafe-ai/sdk)
- The logo mesh follows the reference icon. The game pieces are colored reliefs of the nine crops. Jev sees the original pink crops. Font licenses for Inter Tight and IBM Plex Mono are included in the HTML.
- Biti, the headphone-wearing bird, is original artwork made with OpenAI Images. The still and animated assets ship with the player. The score was composed locally in JavaScript. No player has access to any creator account or API credit.
