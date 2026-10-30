# Voice Chat MVP

A speech-first assistant you can run on your own machine. Local ears, local
voice, and any OpenAI-compatible model for the brain.

![Chat](docs/chat.png)

- **Speech in:** Moonshine Tiny/Base or Whisper Tiny/Base/Small, running locally
  on CPU via ONNX/CTranslate2.
- **Speech out:** Kokoro v1.0, Supertonic 3, or Piper, running locally on CPU.
- **Brain:** DeepSeek by default (`deepseek-flash`), or OpenAI, OpenRouter,
  Groq, a local Ollama bridge — anything OpenAI-compatible.
- **UI:** React + Vite + Tailwind + shadcn/ui, with a fast, minimal chat layout.

No Hermes plugin, no shell hooks, no local LLM. The only runtime network call is
the cloud LLM request.

## Model Lab

![Model Lab](docs/model-lab.png)

The **Model Lab** is the place to audition combinations without editing code:

- Switch the STT model (Moonshine Tiny/Base or Whisper Tiny/Base/Small) and the
  TTS engine/voice (Kokoro, Supertonic 3, or Piper) independently.
- Record or drop an audio file, see the transcript, then click **Speak with …**
  to hear the exact same words through the selected voice.
- Type a sample and generate a TTS preview.
- Your selection applies to Chat immediately. Cached models show a green dot;
  the badge tells you whether a model is loaded, cached on disk, or needs a
  first-use download.

## What’s inside

```
.
├── app.py                  # FastAPI backend + model loaders
├── requirements.txt
├── README.md
├── docs/                   # screenshots
└── web/
    ├── src/                # React + shadcn/ui frontend source
    ├── dist/               # generated build output (gitignored)
    ├── package.json
    └── vite.config.ts
```

The speech model code lives in `app.py`; the UI source is in `web/`. The built
files in `web/dist/` are generated and not committed. Build them once before
running the app:

## Requirements

- **Python 3.10–3.13** (3.13 recommended). ONNX Runtime and Kokoro do not
  reliably ship wheels for 3.14 yet.
- **Node 20.19+ or 22.12+** to build the frontend (Node 22 recommended).
- **~1 GB free disk** depending on which models you audition.
- **Internet on first use** for model downloads and for the cloud LLM.
- **ffmpeg** is optional. It is only needed when decoding uploaded formats other
  than WAV. In-app recordings are captured as WAV, so they do not need it.

## Quick start

```bash
# 1. Python environment
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Build the frontend
cd web
npm install
npm run build
cd ..

# 3. Run the app
python app.py
```

Open <http://127.0.0.1:7860>.

With `uv`:

```bash
uv venv --python 3.13
source .venv/bin/activate
uv pip install -r requirements.txt
cd web && npm install && npm run build && cd ..
python app.py
```

### Rebuilding the frontend

```bash
cd web
npm install
npm run build
cd ..
```

### Frontend dev mode

Run the backend on 7860 and Vite on 5173 in two terminals:

```bash
python app.py
```

```bash
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api` to the FastAPI server, so
hot-reload works while the speech models stay in one Python process.

## API key

Paste a key into **Settings**, or export it before starting:

```bash
export DEEPSEEK_API_KEY="sk-..."
python app.py
```

Defaults:

| Setting | Default |
|---|---|
| Base URL | `https://api.deepseek.com` |
| Model | `deepseek-flash` |

Any OpenAI-compatible provider works:

| Provider | Base URL | Model |
|---|---|---|
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| OpenRouter | `https://openrouter.ai/api/v1` | a model slug from OpenRouter |
| Groq | `https://api.groq.com/openai/v1` | e.g. `llama-3.3-70b-versatile` |
| Ollama (OpenAI bridge) | `http://127.0.0.1:11434/v1` | your local model |
| OpenCode Go | `https://opencode.ai/inference/go/openai/v1` | e.g. `deepseek-v4.1-flash` |

### OpenCode Go

OpenCode Go requires a stable session header. The app sends a
`x-opencode-session` value automatically — one per conversation, and a fresh one
when you click **New chat** — plus a custom `voice-chat-mvp/1.0` user agent. That
is what the missing-header 400 was asking for.

Use the documented Go gateway base URL:

```text
Base URL: https://opencode.ai/inference/go/openai/v1
Model:    deepseek-v4.1-flash
```

If you already use the Zen base `https://opencode.ai/zen/go/v1`, it should work
too now; the session header is the missing piece. The docs currently list the
DeepSeek model as `deepseek-v4.1-flash`; if `deepseek-v4-flash` returns a
model-not-found after the header fix, switch to that id.

OpenCode Go is intended for coding-agent traffic, and OpenCode monitors usage
for abuse. Keep that in mind when using it with a voice assistant.


The key is kept in `sessionStorage` (this browser tab) and sent to the local
backend, which forwards it to the configured endpoint. It is not written to disk
and never appears in `/api/config`.

## First run

The first request for each model downloads it into `./models/`:

| Model | Approx. size | Notes |
|---|---|---|
| Moonshine Tiny | ~110 MB | Fastest STT, good for clear English |
| Moonshine Base | ~250 MB | More accurate, a little slower |
| Whisper Tiny | ~75 MB | Fast multilingual STT |
| Whisper Base | ~145 MB | Good accuracy/speed balance |
| Whisper Small | ~485 MB | Noticeably more accurate; slower |
| Distil-Whisper Large v3 | ~1.5 GB | English-only, near-large accuracy |
| Whisper Large v3 Turbo | ~1.6 GB | Best multilingual accuracy; slow on CPU |
| Kokoro v1.0 | ~340 MB | One model unlocks all Kokoro voices |
| Supertonic 3 | ~385 MB | 44.1 kHz, 10 voices, 31 languages |
| Piper voice | ~60 MB each | One model per voice |

Hugging Face downloads are cached under `./models/huggingface/`. The badges in
the UI distinguish **Loaded** (in memory), **Cached** (on disk, ready to load)
and **Download** (first use). Kokoro’s ONNX files live in `./models/kokoro/`,
Supertonic’s in `./models/supertonic/`, and Whisper’s in `./models/whisper/`.

The first TTS request is the slow one: it loads the model and warms up. Later
replies are much faster. All speech inference is CPU-only.

## Using it

### Chat

1. Press the mic, speak, then press **Stop & send**. The app transcribes with
   the selected STT model, sends the text, and speaks the reply automatically
   when auto-play is on.
2. Use the **X** in the recording bar to cancel without sending. You can also
   type in the text box or use the upload button for an existing audio file.
3. The composer shows the active STT and TTS models; change them in the top bar,
   the mobile **Models** dialog, or the Model Lab.
4. **New chat** clears the conversation. The current chat lives in memory; it is
   not persisted across reloads.
5. The system prompt asks for short, conversational replies. Edit it in
   Settings if you want longer answers.

### Settings

- API key, Base URL, Model.
- System prompt.
- **Speak replies automatically**: when off, the audio player waits for you to
  press play.
- Settings are stored in `localStorage` except the API key, which is
  session-only.

### Model Lab

- Pick a model in each card and test it. The active setup strip always shows the
  combination that Chat will use.
- For STT: record, upload, or drop audio. The transcript appears with copy and
  speak actions.
- For TTS: choose engine and voice, edit the sample text, and generate a
  preview.
- **Speak with …** after a transcript is a full local round-trip: selected STT
  transcribes, selected TTS speaks the exact transcription. No cloud involved.

## Diagnostics and benchmarking

Every Model Lab run now reports timing and process resource numbers:

- **Load** — model load time (0 means it was already warm)
- **Transcribe / Synthesize** — inference time
- **RTF** — inference time ÷ audio duration; below 1× is faster than realtime
- **Realtime** — how many seconds of audio per second of compute
- **Peak RAM / RAM Δ** — whole-app peak and the memory added by that run
- **CPU** — average process CPU; can exceed 100% because it sums cores
- **Model size** — on-disk footprint
- **Language** for STT; **sample rate** for TTS

The **Benchmark** card at the bottom of Model Lab runs every cached model on the
same audio and sample text. STT results include the transcript (so you can judge
accuracy); TTS rows have a play button and include sample rate. Only cached
models are tested, so the benchmark never starts a surprise download. The first
row may show a real load if the model is cold; warm models show `0.00s`.

![Benchmark](docs/benchmark.png)

Example from this machine (warm, Apple-silicon CPU; 6.2 s speech sample; use the
ratios, not the absolute times, for phone estimates):

| Model | Infer | RTF | Model size |
|---|---:|---:|---:|
| Moonshine Tiny | 0.14 s | 0.02× | 104 MB |
| Moonshine Base | 0.20 s | 0.03× | 236 MB |
| Whisper Tiny | 0.40 s | 0.07× | 72 MB |
| Whisper Base | 0.67 s | 0.11× | 139 MB |
| Kokoro Heart | 1.39 s | 0.23× | 337 MB |
| Supertonic F1 | 1.52 s | 0.23× | 385 MB |
| Piper Lessac | 0.16 s | 0.03× | 60 MB |

For a mobile target, model size and RTF are the most portable signals: a phone
will be slower than this Mac, but the ordering is usually similar. Kokoro Heart
is a strong quality/memory compromise; Whisper Tiny or Moonshine Tiny are the
lightest STT options. Restart the app before a benchmark if you want cold-load
and cold-RAM numbers; otherwise the figures describe warm models.

The raw `metrics` object is also returned by `POST /api/stt` and `POST /api/tts`
for scripts and future mobile builds.

## Auditioning models

### STT

- **Moonshine Tiny / Base** — English-first, ONNX, very fast on CPU. Tiny is the
  default; Base is more accurate on noisy or accented audio.
- **Whisper Tiny / Base / Small** — multilingual via `faster-whisper` +
  CTranslate2 on CPU. Tiny is quick; Base is a good default alternative; Small
  is noticeably more accurate and slower. Whisper auto-detects the language.
- **Distil-Whisper Large v3** — English-only, close to large-v3 accuracy with
  lower latency.
- **Whisper Large v3 Turbo** — the best multilingual accuracy here, but the
  slowest on CPU.

Set the default with:

```bash
VOICE_CHAT_STT_MODEL=whisper-base python app.py
```

Whisper models are cached under `./models/whisper/`. The first request downloads
the selected model; `faster-whisper` does not need a system ffmpeg install.

### TTS

- **Kokoro** — 24 kHz, 54 voices. The curated list includes US and UK female and
  male voices. Kokoro is one model, so switching voices is instant once loaded.
  Heart remains the default.
- **Supertonic 3** — 44.1 kHz, 10 presets (F1–F5, M1–M5), 31 languages, and
  extremely fast CPU inference. It is a good texture contrast to Kokoro. The
  model uses the OpenRAIL-M license and the upstream repository is archived, but
  its ONNX weights are still downloadable.
- **Piper** — 22.05 kHz, one small model per voice. Great for speed and a
  different texture. The UI ships with US and UK English voices.

To add a Piper voice, add its key to `PIPER_VOICES` in `app.py`:

```python
PIPER_VOICES = [
    "en_US-lessac-medium",
    "en_US-amy-medium",
    "en_GB-alba-medium",
    "de_DE-thorsten-medium",
]
```

The backend derives the Hugging Face path from the name, so any voice in
[`rhasspy/piper-voices`](https://huggingface.co/rhasspy/piper-voices) should
work. Names follow `language-speaker-quality`.

To add a Kokoro voice, add its id to `KOKORO_VOICES` in `app.py`. The ids must
exist in the v1.0 voices file.

### Speech cleanup

TTS reads `speech_text()` in `app.py`, which strips code blocks, links,
markdown, and bullet markers, then caps very long replies at roughly 1,200
characters. Adjust `MAX_SPEECH_CHARS` if you want longer spoken answers.

## Configuration

Environment variables (all optional):

| Variable | Default | Purpose |
|---|---|---|
| `DEEPSEEK_API_KEY` | empty | server-side API key fallback |
| `VOICE_CHAT_BASE_URL` | `https://api.deepseek.com` | default API endpoint |
| `VOICE_CHAT_MODEL` | `deepseek-flash` | default model |
| `VOICE_CHAT_STT_MODEL` | `moonshine/tiny` | default STT model |
| `VOICE_CHAT_TTS_ENGINE` | `kokoro` | default TTS engine |
| `VOICE_CHAT_TTS_VOICE` | `af_heart` | default TTS voice |
| `VOICE_CHAT_PORT` | `7860` | server port |
| `VOICE_CHAT_HOST` | `127.0.0.1` | bind address |
| `VOICE_CHAT_MODEL_DIR` | `./models` | model + generated audio cache |

Generated reply audio is written to a per-process folder under the model dir and
is served at `/api/audio/<file>.wav`.

## HTTP API

The frontend uses these endpoints; they are handy for scripts or debugging:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/config` | defaults, env-key status, cache path |
| `GET` | `/api/models` | STT/TTS registry, loaded/cached state |
| `POST` | `/api/chat` | chat with an OpenAI-compatible endpoint |
| `POST` | `/api/stt` | multipart audio → transcript |
| `POST` | `/api/tts` | text + engine + voice → WAV URL |
| `GET` | `/api/audio/<name>` | generated WAV file |

The API is intended for local use. There is no authentication.

## Troubleshooting

**Python 3.14 install failures.** ONNX Runtime and Kokoro wheels are not
reliable on 3.14. Recreate the venv with Python 3.13.

**“The frontend has not been built yet.”** `web/dist/` is missing. Run
`cd web && npm install && npm run build`, then restart `python app.py`.

**Mic doesn’t work.** Browsers require a secure context; `127.0.0.1` qualifies.
Allow microphone access, and check that another app isn’t holding the mic. The
upload button is a reliable fallback. On macOS, the browser needs microphone
permission in System Settings.

**A Piper voice download seems stuck.** The backend disables Hugging Face’s Xet
transfer path (`HF_HUB_DISABLE_XET=1`) because it can stall on some networks.
Downloads use plain HTTP. If a file was interrupted, remove
`./models/huggingface` and retry.

**First reply takes a long time.** It is downloading/loading the selected STT
model (Whisper Large can be ~1.6 GB) or the TTS model (Supertonic is ~385 MB).
Watch the status in the composer and the Model Lab badges.

**Port already in use.** `VOICE_CHAT_PORT=7861 python app.py`. If you use Vite
dev mode, update the proxy target in `web/vite.config.ts` to match.

**Reset everything.** Stop the app and `rm -rf ./models`; the next run downloads
fresh.

## Notes

- Speech models run locally; the LLM is the only network dependency at runtime.
- Model loads are lazy and thread-safe. TTS is serialized so one model is used at
  a time; STT inference is serialized as well.
- Each reply gets a unique WAV path, so the UI never serves a stale audio file.
- The frontend uses browser WAV recording, so microphone input does not require
  ffmpeg.
- The key is sent through the local FastAPI process to the provider. Keep the
  server bound to `127.0.0.1` unless you add authentication.
- Licenses: the app code is yours to use; Moonshine is MIT, Whisper and
  faster-whisper are MIT, Kokoro’s model is Apache-2.0, Supertonic’s code is MIT
  with OpenRAIL-M model weights, and `piper-tts` is GPL-3.0.
