<div align="center">

<img src="apps/web/public/icon.svg" width="72" height="72" alt="" />

# Teleprompter

**A script that follows your voice, so you never lose your place.**

Paste your talk, tap the microphone and speak. The script moves with you. The line you are on
stays at eye level, and the words you have already said fade out.

<br />

<img src="docs/images/presenter-desktop.png" alt="The presenter view following a speaker in the Cosmic Night theme. Words already said are faded, the words being heard are tinted violet, and the next word is boxed and underlined on the reading line." width="860" />

<sub>Mid-talk: <b>faded</b> words are said, <b>tinted</b> words are being heard, and the <b>boxed</b> word is next. (Recorded with the built-in practice mode.)</sub>

<br />
<br />

[![CI](https://github.com/rimorin/tk_teleprompter/actions/workflows/ci.yml/badge.svg)](https://github.com/rimorin/tk_teleprompter/actions/workflows/ci.yml)
![Node 26+](https://img.shields.io/badge/node-26%2B-3c873a)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Why](#why-this-exists) · [How it works](#how-it-works) · [Features](#features) ·
[Privacy](#privacy) · [Quick start](#quick-start) · [Deploy](#deploying) ·
[Under the hood](#under-the-hood)

</div>

---

## Why this exists

Speakers use notes to stay on track. But notes on a phone or tablet cause two problems:

- **You have to scroll.** Each swipe pulls your attention away from your audience.
- **You have to look up.** When you look back down, you see a wall of text and must find your
  place again.

<p align="center">
  <img src="docs/images/why.svg" width="860" alt="Left: notes on a phone, a wall of text with the question 'Where was I?'. Right: Teleprompter, with your current line highlighted at eye level and a 'Following you' label." />
</p>

<table>
<tr>
<td width="33%" valign="top">

**Eye contact builds trust**

In a classic study, speakers who made more eye contact were rated as more credible
([Beebe, 1974][beebe]).

</td>
<td width="33%" valign="top">

**Looking down reads as nerves**

Speaking coaches warn that it signals uncertainty, even when you feel fine ([Janicek][janicek]).

</td>
<td width="33%" valign="top">

**A fixed-speed scroll doesn't wait**

It keeps moving when you pause, and falls behind when you skip. On TV, a person scrolls to match
the speaker ([Teleprompter.com][operator]), for a few hundred dollars a day ([UK][rate-uk],
[US][rate-us]).

</td>
</tr>
</table>

<p align="center">
  <img src="docs/images/pace.svg" width="860" alt="Chart of place in the script over time. The speaker pauses for a laugh, then skips a sentence. A fixed-speed scroll keeps moving during the pause and runs ahead, then falls behind after the skip. Voice following stays on the speaker's line." />
</p>

**Teleprompter does that job for you.** It listens while you speak, works out where you are in the
script, and keeps that line in view, so you can look up and your place is still there when you
look back down.

### Who it's for

Most coaches suggest speaking from a few notes rather than reading a full script
([example][notes]). A word-for-word script still makes sense when:

- the exact words matter: a statement, a pitch, a eulogy or a toast
- you are speaking in a second language
- you are recording a video
- you want a safety net for nerves

Put your phone or tablet on a stand at eye level: reading from a phone in your hand looks
unprepared ([Vital Speeches][phone]).

### How it compares

|                                                                                  | Waits when you pause | Where it runs                   | Cost                                                                                    |
| -------------------------------------------------------------------------------- | -------------------- | ------------------------------- | --------------------------------------------------------------------------------------- |
| Notes on your phone                                                              | You scroll yourself  | Any phone                       | Free                                                                                    |
| Fixed-speed scroll                                                               | No                   | Most teleprompter apps          | Free to paid                                                                            |
| Human operator                                                                   | Yes                  | A person next to the camera     | A few hundred dollars a day                                                             |
| Voice-scroll apps, such as [PromptSmart][promptsmart] and [Speakflow][speakflow] | Yes                  | App or browser                  | Free tier, then about $10–15 a month                                                    |
| **This app**                                                                     | **Yes**              | **Any browser, or your server** | **Free and open source.** The speech service costs about $0.15–0.50 per hour of talking |

What this one adds: your script never leaves your browser, you can host it yourself, the buttons
work with no network at all, and it copes with talks that go off plan (see below).

[beebe]: https://www.tandfonline.com/doi/abs/10.1080/03634527409378052
[janicek]: https://janicekperformancegroup.com/dont-look-down-eye-contact-tips-that-transform-your-public-speaking-impact/
[operator]: https://www.teleprompter.com/blog/teleprompter-operator
[rate-uk]: https://floatingharbour.co.uk/hires-and-spaces/equipment-hire/prompting/autocue-ssp17-teleprompter
[rate-us]: https://www.shoots.video/job/need-teleprompter-operator-for-pharmaceutical-corporate-video/
[notes]: https://quickanddirtytips.com/?p=60739
[phone]: https://prorhetoric.com/vital-speeches-editor-sez-no-reading-speeches-off-your-cellular-telephone/
[promptsmart]: https://apps.apple.com/app/id894811756
[speakflow]: https://www.speakflow.com/pricing

## How it works

<table>
<tr>
<td width="45%" align="center" valign="top">

<img src="docs/images/following.gif" width="300" alt="Animation of the presenter view on a phone: as the simulated speaker talks, the spoken words fade, the boxed next word glides along the reading line, and after a few seconds the buttons slide away." />

<sub>Practice mode reading the sample talk, in real time. The buttons step aside after 3 seconds.</sub>

</td>
<td valign="top">

### 1 · Add your script

Paste it, or upload a `.txt` or `.docx` file. Your paragraphs stay exactly as you wrote them.

### 2 · Start presenting

Choose a text size and theme you like. Tap the microphone.

### 3 · Just talk

The script follows you, and the buttons slide out of the way. Tap the screen to bring them back.
To jump somewhere yourself, pause and tap any word.

</td>
</tr>
</table>

### Reading the screen

| You see                    | It means                                     |
| -------------------------- | -------------------------------------------- |
| Faded text                 | You have said this                           |
| Tinted, dimmer text        | What the app is hearing right now            |
| Boxed, underlined word     | Your next word. It glides along as you speak |
| Glowing marks at each edge | The reading line. Your line stays here       |
| Dashed underline           | Where a **Jump to …** button would take you  |
| A small glowing line below | The buttons, tucked away. Tap to show them   |

### Made for talks that don't go to plan

<table>
<tr>
<td align="center" width="50%" valign="top">

<img src="docs/images/off-script.gif" width="300" alt="Animation on a phone: the speaker goes off script to tell a story. The highlight stays on the same word, the status changes from Following to Waiting for script and the buttons come back. When the speaker returns to the script, the status turns back to Following and the highlight moves on." />

**You tell a story: it waits**<br />
<sub>The status turns to <i>Waiting for script</i> and your place stays put. Back on script, it finds you.</sub>

</td>
<td align="center" width="50%" valign="top">

<img src="docs/images/skip.gif" width="300" alt="Animation on a phone: the speaker skips two paragraphs. A 'Jump to …' button appears above the bottom buttons, quoting the words being heard. A few seconds later the script jumps ahead by itself to the new place." />

**You skip a section: it offers a jump**<br />
<sub>A <b>Jump to …</b> button quotes what it hears. Tap it, or keep talking and it jumps by itself.</sub>

</td>
</tr>
</table>

<p align="center"><sub>Both recorded in practice mode ("Ad-lib, pause & skip"), played at 1.5× speed.</sub></p>

| When you…                                             | The app…                                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Pause** to breathe or think                         | waits. Nothing moves while you are silent.                                                 |
| **Go off script** to tell a story                     | keeps your place, however long the story, then picks up when you come back to the script.  |
| **Say it differently** or stumble                     | copes with misheard words, "um" and "so", "I'll" for "I will", and small wording changes.  |
| **Reword whole lines**                                | can follow the meaning instead of the exact words: turn on **Follow my own words** (beta). |
| **Skip** a sentence or two                            | catches up by itself after about 5 words (about 2 seconds).                                |
| **Skip** a whole section                              | offers a **Jump to …** button, and jumps by itself when sure.                              |
| **Repeat** a line for effect                          | never jumps backward by itself.                                                            |
| **Reload the page** (or the phone does, after a call) | offers **Resume** at the word where you stopped.                                           |
| **Lose the network**                                  | reconnects by itself and carries on, even when the link freezes without an error.          |
| **Lose the mic**                                      | stops where you are and tells you.                                                         |

Whatever happens, the Previous and Next buttons still work: they need no network and no microphone.

> [!NOTE]
> A phrase that appears more than once in your script, like "at the end of the day", never makes
> the script jump on its own. It waits for the next few words, which tell the places apart.

## Features

<table>
<tr>
<td width="50%" valign="top">

**Made for the stage**

- Large text. Change the size, line spacing, column width and font.
- Five themes (Graphite, Cosmic Night, Ember, Aurora and Daylight), or Auto: matches your device,
  but stays dark while you present so the screen never lights up a dark stage.
- Mirrored text for teleprompter glass.
- Move the reading line. By default it sits near the top, close to your camera.
- Smooth scrolling that starts gently, ignores tiny moves and respects "reduce motion".
- The buttons slide away while it follows you, so only your script is on screen. A tap brings
  them back.

</td>
<td width="50%" valign="top">

**Hands-free, with manual control**

- Follows your voice, with a clear status: _Listening_, _Waiting for script_, _Paused_.
- A talk timer that starts when you start speaking. When you finish, the end of the script shows
  how long you spoke.
- Tap any word or paragraph to jump there: while paused, with the mic off, or while it waits for
  you. While it follows you, stray touches are ignored, and Stop needs a short hold.
- Previous and next buttons that step by paragraph.
- A ring around the mic that moves with your voice, so you can see it hears you.
- Keyboard shortcuts, and support for presenter clickers (Page Up / Page Down).

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Phone and tablet first**

- Big buttons within thumb reach.
- Keeps the screen on while you present.
- Works in portrait and landscape.
- Add it to your home screen like an app.
- Easy on the battery: as words fade, only the paragraph you are reading is redrawn.
- Light on mobile data: it sends compressed audio, about 16 kbit/s on current Safari and Chrome,
  and keeps up even on a weak signal.

</td>
<td width="50%" valign="top">

**Tune it, or practise first**

- Two speech models. **Fastest** (Deepgram Flux, the default) confirms each word without waiting
  for a pause. **Standard** (Deepgram Nova-3) confirms words at each short pause.
- **Best quality** sends uncompressed audio (about 2 MB a minute) for fewer wrong words. Use it on
  strong Wi-Fi.
- **Follow my own words** (beta, English only, off by default) keeps your place when you say a
  line differently from how it's written. It downloads about 28 MB and runs on your device.
- A practice mode acts like a speaker (clean, noisy, or with skips and stories). No microphone or
  API key needed.
- Manual mode works fully offline.

</td>
</tr>
</table>

### A talk, from start to finish

<table>
<tr>
<td align="center" width="33%"><img src="docs/images/start-phone.png" width="240" alt="First screen on a phone: 'Add your talk', with Paste, Upload a file and Try the sample buttons, a small demo of a line being followed, and three steps." /><br /><b>1 · Add your talk</b><br /><sub>Paste it, upload a file, or try the sample</sub></td>
<td align="center" width="33%"><img src="docs/images/setup-phone.png" width="240" alt="Setup screen on a phone with the sample script in the editor, a green 'Voice ready' label, the word count and speaking time, and a Start presenting button." /><br /><b>2 · Check it over</b><br /><sub>See the length, and that voice following is ready</sub></td>
<td align="center" width="33%"><img src="docs/images/settings-phone.png" width="240" alt="Settings sheet on a phone with the text size slider above the theme picker." /><br /><b>3 · Make it readable</b><br /><sub>Set the text size and pick a theme</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/images/presenter-phone.png" width="240" alt="Presenter view on a phone following along. Only the script is on screen; the buttons have slid away into a small glowing line at the bottom." /><br /><b>4 · Just talk</b><br /><sub>Only your script is on screen</sub></td>
<td align="center"><img src="docs/images/jump-phone.png" width="240" alt="Presenter view on a phone after the speaker skipped ahead: a 'Jump to …this is complicated. But it' button with a Tap label sits above the bottom buttons." /><br /><b>5 · Skipped ahead?</b><br /><sub>One tap on <b>Jump to …</b> catches up</sub></td>
<td align="center"><img src="docs/images/finished-phone.png" width="240" alt="End of the script on a phone: 'End of script', then 1:08 in large digits with 'talk time · 170 words'." /><br /><b>6 · Finish</b><br /><sub>See how long you spoke</sub></td>
</tr>
</table>

## Privacy

<p align="center">
  <img src="docs/images/privacy.svg" width="860" alt="Three boxes in a row. Your device holds your script, which stays there, and finds your place. Your voice goes to the app server, which stores nothing, and on to the speech service. Only the words heard come back." />
</p>

- **Your script never leaves your browser.** It is saved on your device only. `.docx` files are
  read on your device too. "Follow my own words" compares meaning on your device as well.
- **Audio is sent only while the microphone is on.** It goes through the app server to the speech
  service, [Deepgram](https://deepgram.com), which turns it into text. The app opts out of
  Deepgram using it to train models.
- **The server stores nothing.** No audio, no text, and it never logs what you say.
- **The API key stays on the server.** Your browser never sees them.

---

## Quick start

**You need:** Node.js 26 or newer, [pnpm](https://pnpm.io) 11, and a
[Deepgram](https://deepgram.com) API key for voice following.

> [!TIP]
> No key yet? Manual mode and practice mode work without one.

```bash
git clone https://github.com/rimorin/tk_teleprompter.git && cd tk_teleprompter
pnpm install

cp apps/server/.env.example apps/server/.env   # then set DEEPGRAM_API_KEY
pnpm dev                                        # web on :5173, server on :8787
```

Open **http://localhost:5173**, choose **Try the sample**, then **Start presenting**.

### On your phone or tablet

Browsers only allow the microphone on secure (HTTPS) pages. Use the HTTPS dev mode:

```bash
pnpm dev:mobile
```

Open the `https://<your-computer's-IP>:5173` address it prints, on a device on the same Wi-Fi.
You will see a certificate warning once. That is expected for a local test certificate.

### Keyboard shortcuts

| Key                     | Action                                                |
| ----------------------- | ----------------------------------------------------- |
| `M`                     | Start or stop the microphone                          |
| `Space`                 | Pause or resume following                             |
| `↑` `↓` · `PgUp` `PgDn` | Previous or next paragraph (works with most clickers) |
| `Home`                  | Back to the start                                     |
| `+` `-`                 | Bigger or smaller text                                |
| `F`                     | Full screen                                           |
| `D`                     | Diagnostics panel                                     |
| `?`                     | Show all shortcuts                                    |

## Deploying

Two containers: **`web`** (public) and **`api`** (private, holds the API keys). They run on
any container host (Docker Compose, Kubernetes, Railway, Render, Fly.io…), or put the front end
on a static host and run the API elsewhere.

```bash
cp apps/server/.env.example apps/server/.env    # API key(s), APP_ACCESS_CODE
docker compose up --build                        # http://localhost:8080
```

> [!IMPORTANT]
> For a public site, set `APP_ACCESS_CODE`. Speakers enter it once on each device. This stops
> strangers from using up your speech service credit. Limits on sessions, sessions per IP and session
> length are built in too.

**[DEPLOYMENT.md](DEPLOYMENT.md)** has the requirements, every setting, and a step-by-step guide
for each option.

---

## Under the hood

### The big picture

```mermaid
flowchart LR
    subgraph browser["Browser"]
        direction TB
        mic["Microphone"] --> enc["Audio capture<br/>compressed Opus<br/>(raw PCM for Best quality<br/>and some older browsers)"]
        match["Matcher<br/>finds your place"] --> view["Script view<br/>scrolls to your line"]
        taps["Taps and keys"] --> view
    end
    subgraph backend["Server (Fastify)"]
        relay["Relay<br/>access code · limits"]
    end
    dg["Deepgram<br/>Nova-3 or Flux"]

    enc -- "audio · WebSocket" --> relay --> dg
    dg -- "words heard" --> relay -- "words heard" --> match
```

### One sentence, step by step

<details>
<summary><b>How guesses and final results move the highlight</b></summary>
<br />

The speech service sends two kinds of results. A **guess** comes quickly and may change. A
**final** result comes a moment later and does not change. The app uses each one differently.
Nova-3 finalizes a phrase at each short pause. Flux finalizes only when you finish a thought, so
the app treats each Flux word as final once a newer word follows it, or two when Flux is
less sure of the word: usually over a second sooner than Nova-3.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant App as Browser
    participant DG as Speech service (via the server)

    You->>App: "Today I want to share…"
    App->>DG: audio, every 100 ms
    DG-->>App: guess: "today I want"
    Note over App: Highlight moves ahead<br/>(can still change)
    DG-->>App: final: "today I want to share"
    Note over App: Words fade as spoken<br/>(locked in, never moves back)
```

A guess can even carry the highlight across a skipped sentence before the final result
arrives, so the screen catches up sooner.

</details>

### How the matcher finds your place

It compares the last ~8 words you said with the script. It allows for misheard words, extra
words, missed words, "um"s and spoken numbers ("twenty twenty five" = "2025").

<img src="docs/images/matcher.svg" width="860" alt="Animation generated from the real matcher. Words heard appear as chips. Interim words move a dashed tentative cursor through the script; a final result moves the solid confirmed cursor and dims the spoken words. The filler 'uh' is ignored, 'twenty three' matches 'twenty-three', and after a skipped sentence the cursor waits for five matching words before catching up." />

<sub>Every cursor position in this animation comes from running the real matcher on these words.</sub>

<details>
<summary><b>The decision, step by step</b></summary>
<br />

```mermaid
flowchart TD
    heard["New words heard"] --> near{"Do they match the text<br/>just ahead of you?"}
    near -- "yes" --> move["Move forward"]
    near -- "they match text<br/>you already said" --> hold["Stay put<br/>(you are repeating)"]
    near -- "they match a sentence or two ahead,<br/>and nowhere else (5+ words)" --> skip["Catch up to you"]
    near -- "no" --> far{"Do they match a rare phrase<br/>further ahead, and only there?"}
    far -- "yes" --> offer["Show a 'Jump to …' button<br/>(one tap moves you there)"]
    offer -- "about 10 words agree" --> jump["Jump ahead by itself"]
    offer -- "you carry on where you were" --> gone["The button goes away"]
    far -- "not sure" --> wait["Stay put<br/>after a few misses: 'Waiting for script'"]
```

</details>

- **Short skips are followed by themselves.** Up to about 40 words ahead, 5 words that match
  well are enough, as long as they match nowhere else in the script. Even a guess can move the
  highlight, so it catches up in about 2 seconds.
- **Far jumps are careful.** Quoting a later part of your talk ("later I'll show you…") must not
  move the script, so a far jump needs about 10 agreeing words. The **Jump to …** button appears
  much sooner, after about 5 words, so a real skip is still one tap away.
- **Repeated phrases never cause a skip.** If the words also match another place in the script,
  it waits for more.
- **Close enough counts.** "I'll" matches "I will", words that sound alike match ("cache" and
  "cash"), and numbers match their British reading too ("two thousand and twenty five").
- **Follow my own words** is a second opinion, used only while word matching is stuck. A small
  sentence model (bge-small-en-v1.5, run in a worker with onnxruntime-web) scores how close your
  latest words are in meaning to the next sentences, and the place moves on once it is sure.
- It is a **pure function**: `update(context, state, transcriptEvent) → state`. It has no
  network or speech service code, so it is easy to test.
- All the limits live in one file:
  [`packages/shared/src/matcher/config.ts`](packages/shared/src/matcher/config.ts).

A practice simulator makes realistic speech results (mistakes, "um"s, pauses, skips, stories and
repeats) and knows the true position. Tests use it to measure how closely the matcher follows.

### Project layout

```
apps/
  web/        React + Vite front end (presenter, setup, audio capture)
  server/     Fastify WebSocket relay, Deepgram adapters (Nova-3 and Flux), access control
packages/
  shared/     Message formats, tokenizer, matcher, simulator (used by both apps)
docs/         Screenshots and illustrations
deploy/       Optional platform helpers (Cloudflare)
DEPLOYMENT.md Deployment guide for any platform
compose.yaml  Run the production images with Docker Compose
```

### Tech stack

TypeScript (strict) · React 19 · Vite 8 · Fastify 5 · `ws` · Zod · Web Audio `AudioWorklet`,
WebCodecs `AudioEncoder` and MediaRecorder (Opus) · Deepgram (Nova-3 and Flux)
speech-to-text · onnxruntime-web (the optional meaning model) · mammoth (reads `.docx` in the
browser) · Caddy · Vitest + Testing Library · pnpm workspaces.

## Development

| Command                        | What it does                                             |
| ------------------------------ | -------------------------------------------------------- |
| `pnpm dev`                     | Web (http://localhost:5173) and server, with live reload |
| `pnpm dev:mobile`              | The same, over HTTPS on your local network for phones    |
| `pnpm test`                    | All tests                                                |
| `pnpm lint` · `pnpm typecheck` | ESLint · TypeScript                                      |
| `pnpm build`                   | Production builds (static web files, one-file server)    |
| `pnpm verify`                  | Everything CI runs: lint, typecheck, tests and builds    |

Server settings (API key, access code, limits, allowed origins) are explained in
[`apps/server/.env.example`](apps/server/.env.example).

## Limitations

- **English only for now.** The design works for other languages, but it has not been tuned for
  them yet.
- **The highlight can be a little behind your voice.** How much depends on your network and on
  the speech model: with Standard, words are locked in at each short pause; with Fastest, about a
  second after you say them.
- **Very noisy rooms and heavy rewording** make it less reliable. It stays put rather than guess,
  and a tap where you are always puts you back on track.
- **On iPhone and iPad, switching apps or locking the screen stops the microphone.** Start it
  again when you come back. (The app keeps the screen on while you present to help with this.)
- **Words said while the network is down are skipped,** not replayed. It reconnects by itself
  and usually finds you again within a few words.
- PDF import is not supported yet. Use `.txt` or `.docx`.

## Roadmap

- Stage directions like `[PAUSE]` or `[SLIDE 5]` that are shown but not read
- Presets for webcams, teleprompter glass and reading distance
- PDF import and more languages

## Contributing

Issues and pull requests are welcome. Run `pnpm verify` before you open a PR. If you change the
matcher, please add a test or simulator scenario that shows what you improved.

## License

[MIT](LICENSE) © 2026 John-Eric Kwan
