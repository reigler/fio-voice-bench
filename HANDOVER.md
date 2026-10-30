# Handover

## What this is

A FastAPI and React voice chat prototype with local STT, a cloud LLM, and local TTS.

## Hardware in the loop (device board, microphone, link: BLE / WiFi / USB / other)

Browser microphone or audio upload only in code. No device board or physical link is implemented. Hardware target unknown.

## Where wake word and VAD run

No wake word in code. Whisper VAD filtering runs in the backend transcription path (`app.py`, `transcribe()`, `vad_filter=True`).

## STT model(s) and version

Moonshine tiny/base and Whisper tiny/base/small/distil-large-v3/large-v3-turbo. Model IDs and backends are in `app.py` (`STT_MODELS`). Exact resolved package and model versions are unknown; `requirements.txt` gives minimum package versions.

## LLM provider(s), model(s), and whether reasoning or thinking mode is enabled

Any OpenAI-compatible endpoint. Default base URL is `https://api.deepseek.com` and default model is `deepseek-flash` (`app.py`). No reasoning or thinking parameters are set in `chat_llm()`.

## TTS model(s) and version

Kokoro v1.0, Supertonic 3, and Piper voices. Model URLs and voice IDs are in `app.py` (`KOKORO_RELEASE` and `TTS_ENGINES`).

## Phone side runtime (Swift / React Native / Flutter / Python / other)

None. The client is a React/Vite web app in `web/`.

## What has been measured so far, and with which method

Model Lab diagnostics and the benchmark card measure load time, inference time, RTF, peak process RSS, RAM delta, CPU, and model size (`app.py`, `web/src/components/diagnostics.tsx`, `web/src/components/model-lab.tsx`). Values are from the local host; phone timings are unknown.

## Known broken things

unknown

## Open questions

unknown
