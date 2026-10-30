"""
voice-chat-mvp — local speech, cloud brain.

FastAPI backend for the React/shadcn frontend.

Local STT:  Moonshine Tiny or Base via useful-moonshine-onnx (auto-downloads)
Local TTS:  Kokoro ONNX (default) or Piper                 (auto-downloads)
Cloud LLM:  any OpenAI-compatible endpoint                 (API key required)

Run:  python app.py
"""

from __future__ import annotations

import atexit
import logging
import os
import re
import shutil
import tempfile
import threading
import time
import urllib.request
import uuid
import wave
from pathlib import Path
from typing import Literal

# ---------------------------------------------------------------------------
# Paths and configuration defaults
#
# Set HF_HOME before any Hugging Face downloads happen so model files stay
# inside ./models instead of scattering across the home directory.
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parent
MODEL_DIR = Path(
    os.environ.get("VOICE_CHAT_MODEL_DIR", ROOT / "models")
).expanduser().resolve()
MODEL_DIR.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("HF_HOME", str(MODEL_DIR / "huggingface"))
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
# Xet downloads can stall on some networks; plain HTTP is slower but reliable.
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

import soundfile as sf  # noqa: E402
import psutil  # noqa: E402
from fastapi import FastAPI, File, Form, HTTPException, UploadFile  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import FileResponse, JSONResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402
from openai import OpenAI  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402
from starlette.concurrency import run_in_threadpool  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s %(name)s: %(message)s",
)
logger = logging.getLogger("voice-chat")

DEFAULT_BASE_URL = os.environ.get("VOICE_CHAT_BASE_URL", "https://api.deepseek.com")
DEFAULT_MODEL = os.environ.get("VOICE_CHAT_MODEL", "deepseek-flash")
DEFAULT_STT_MODEL = os.environ.get("VOICE_CHAT_STT_MODEL", "moonshine/tiny")
DEFAULT_TTS_ENGINE = os.environ.get("VOICE_CHAT_TTS_ENGINE", "kokoro")
DEFAULT_TTS_VOICE = os.environ.get("VOICE_CHAT_TTS_VOICE", "af_heart")

DEFAULT_SYSTEM_PROMPT = (
    "You are a friendly, helpful voice assistant. Your replies are read aloud, so "
    "answer in one to three short, natural sentences unless the user asks for more "
    "detail. Use plain conversational language. Do not use markdown, bullet lists, "
    "code blocks, or emojis. If you do not know something, say so plainly."
)

MAX_HISTORY_MESSAGES = 24
MAX_SPEECH_CHARS = 1_200
MAX_AUDIO_BYTES = 25 * 1024 * 1024

KOKORO_RELEASE = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1"
)
KOKORO_MODEL_URL = f"{KOKORO_RELEASE}/kokoro-v1.0.onnx"
KOKORO_VOICES_URL = f"{KOKORO_RELEASE}/voices-v1.0.bin"

STT_MODELS = [
    {
        "id": "moonshine/tiny",
        "backend": "moonshine",
        "label": "Moonshine Tiny",
        "description": "Fastest. Great for clear English speech.",
        "size": "~110 MB",
    },
    {
        "id": "moonshine/base",
        "backend": "moonshine",
        "label": "Moonshine Base",
        "description": "More accurate, a little slower.",
        "size": "~250 MB",
    },
    {
        "id": "whisper-tiny",
        "backend": "whisper",
        "label": "Whisper Tiny",
        "description": "Multilingual, quick. Good for a first comparison.",
        "size": "~75 MB",
    },
    {
        "id": "whisper-base",
        "backend": "whisper",
        "label": "Whisper Base",
        "description": "Multilingual, a step up in accuracy.",
        "size": "~145 MB",
    },
    {
        "id": "whisper-small",
        "backend": "whisper",
        "label": "Whisper Small",
        "description": "Multilingual and noticeably more accurate; slower.",
        "size": "~485 MB",
    },
    {
        "id": "whisper-distil-large-v3",
        "backend": "whisper",
        "label": "Distil-Whisper Large v3",
        "description": "English only. Near-large accuracy, faster than large.",
        "size": "~1.5 GB",
    },
    {
        "id": "whisper-large-v3-turbo",
        "backend": "whisper",
        "label": "Whisper Large v3 Turbo",
        "description": "Best multilingual accuracy; slowest on CPU.",
        "size": "~1.6 GB",
    },
]

WHISPER_MODEL_SIZES = {
    "whisper-tiny": "tiny",
    "whisper-base": "base",
    "whisper-small": "small",
    "whisper-distil-large-v3": "distil-large-v3",
    "whisper-large-v3-turbo": "large-v3-turbo",
}

WHISPER_REPOS = {
    "whisper-tiny": "Systran/faster-whisper-tiny",
    "whisper-base": "Systran/faster-whisper-base",
    "whisper-small": "Systran/faster-whisper-small",
    "whisper-distil-large-v3": "Systran/faster-distil-whisper-large-v3",
    "whisper-large-v3-turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
}

KOKORO_VOICES = [
    {"id": "af_heart", "label": "Heart", "description": "US · female"},
    {"id": "af_bella", "label": "Bella", "description": "US · female"},
    {"id": "af_sarah", "label": "Sarah", "description": "US · female"},
    {"id": "af_nicole", "label": "Nicole", "description": "US · female"},
    {"id": "af_sky", "label": "Sky", "description": "US · female"},
    {"id": "am_michael", "label": "Michael", "description": "US · male"},
    {"id": "am_adam", "label": "Adam", "description": "US · male"},
    {"id": "bf_emma", "label": "Emma", "description": "UK · female"},
    {"id": "bf_isabella", "label": "Isabella", "description": "UK · female"},
    {"id": "bm_george", "label": "George", "description": "UK · male"},
    {"id": "bm_lewis", "label": "Lewis", "description": "UK · male"},
]

PIPER_VOICES = [
    {
        "id": "en_US-lessac-medium",
        "label": "Lessac",
        "description": "US · female · medium",
    },
    {
        "id": "en_US-amy-medium",
        "label": "Amy",
        "description": "US · female · medium",
    },
    {
        "id": "en_US-ryan-high",
        "label": "Ryan",
        "description": "US · male · high",
    },
    {
        "id": "en_US-hfc_female-medium",
        "label": "HFC Female",
        "description": "US · female · medium",
    },
    {
        "id": "en_GB-alba-medium",
        "label": "Alba",
        "description": "UK · female · medium",
    },
    {
        "id": "en_GB-northern_english_male-medium",
        "label": "Northern English Male",
        "description": "UK · male · medium",
    },
]

SUPERTONIC_VOICES = [
    {"id": "F1", "label": "F1", "description": "Female preset 1"},
    {"id": "F2", "label": "F2", "description": "Female preset 2"},
    {"id": "F3", "label": "F3", "description": "Female preset 3"},
    {"id": "F4", "label": "F4", "description": "Female preset 4"},
    {"id": "F5", "label": "F5", "description": "Female preset 5"},
    {"id": "M1", "label": "M1", "description": "Male preset 1"},
    {"id": "M2", "label": "M2", "description": "Male preset 2"},
    {"id": "M3", "label": "M3", "description": "Male preset 3"},
    {"id": "M4", "label": "M4", "description": "Male preset 4"},
    {"id": "M5", "label": "M5", "description": "Male preset 5"},
]

TTS_ENGINES = [
    {
        "id": "kokoro",
        "label": "Kokoro 82M",
        "description": "Expressive, 24 kHz. One model unlocks every voice.",
        "size": "~340 MB",
        "voices": KOKORO_VOICES,
    },
    {
        "id": "supertonic",
        "label": "Supertonic 3",
        "description": "44.1 kHz, 10 voices, 31 languages. Extremely fast on CPU.",
        "size": "~385 MB",
        "voices": SUPERTONIC_VOICES,
    },
    {
        "id": "piper",
        "label": "Piper",
        "description": "Light and quick, 22.05 kHz. One small model per voice.",
        "size": "~60 MB per voice",
        "voices": PIPER_VOICES,
    },
]

STT_IDS = {model["id"] for model in STT_MODELS}
TTS_ENGINE_IDS = {engine["id"] for engine in TTS_ENGINES}
TTS_VOICE_IDS = {
    engine["id"]: {voice["id"] for voice in engine["voices"]}
    for engine in TTS_ENGINES
}

# Per-process audio output. URLs are stable for the life of the server.
AUDIO_DIR = Path(tempfile.mkdtemp(prefix="audio-", dir=str(MODEL_DIR)))
atexit.register(shutil.rmtree, AUDIO_DIR, ignore_errors=True)

WHISPER_DIR = MODEL_DIR / "whisper"
WHISPER_DIR.mkdir(parents=True, exist_ok=True)
SUPERTONIC_DIR = MODEL_DIR / "supertonic"
SUPERTONIC_DIR.mkdir(parents=True, exist_ok=True)

STT_LABELS = {model["id"]: model["label"] for model in STT_MODELS}
STT_BY_ID = {model["id"]: model for model in STT_MODELS}
TTS_ENGINE_LABELS = {engine["id"]: engine["label"] for engine in TTS_ENGINES}
TTS_VOICE_LABELS = {
    engine["id"]: {voice["id"]: voice["label"] for voice in engine["voices"]}
    for engine in TTS_ENGINES
}


class VoiceChatError(Exception):
    """A user-facing error returned to the frontend as JSON."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class ResourceSampler:
    """Sample process RSS + CPU while an operation runs.

    These are whole-process numbers, including the Python app and ONNX
    runtimes. That is the useful figure when estimating whether something will
    fit on a phone or small device.
    """

    def __init__(self, interval: float = 0.05):
        self.interval = interval
        self.process = psutil.Process()
        self.stop_event = threading.Event()
        self.thread: threading.Thread | None = None
        self.start_rss = 0
        self.peak_rss = 0
        self.start_cpu = 0.0
        self.wall_seconds = 0.0
        self.cpu_percent = 0.0
        self._started_at = 0.0

    def __enter__(self):
        self.start_rss = self.process.memory_info().rss
        self.peak_rss = self.start_rss
        self.start_cpu = sum(self.process.cpu_times()[:2])
        self._started_at = time.perf_counter()
        self.thread = threading.Thread(target=self._sample, daemon=True)
        self.thread.start()
        return self

    def _sample(self):
        while not self.stop_event.wait(self.interval):
            try:
                rss = self.process.memory_info().rss
                self.peak_rss = max(self.peak_rss, rss)
            except psutil.Error:
                return

    def __exit__(self, exc_type, exc, tb):
        self.stop_event.set()
        if self.thread is not None:
            self.thread.join(timeout=1.0)
        self.wall_seconds = time.perf_counter() - self._started_at
        end_cpu = sum(self.process.cpu_times()[:2])
        if self.wall_seconds > 0:
            self.cpu_percent = (
                (end_cpu - self.start_cpu) / self.wall_seconds * 100
            )
        try:
            self.peak_rss = max(self.peak_rss, self.process.memory_info().rss)
        except psutil.Error:
            pass
        return False

    def metrics(self) -> dict:
        return {
            "wall_seconds": round(self.wall_seconds, 3),
            "peak_rss_mb": round(self.peak_rss / 1_048_576, 1),
            "rss_delta_mb": round(
                max(0, self.peak_rss - self.start_rss) / 1_048_576, 1
            ),
            "cpu_percent": round(self.cpu_percent, 1),
        }


# ---------------------------------------------------------------------------
# Model loaders (lazy, thread-safe)
# ---------------------------------------------------------------------------
_stt_models: dict[str, object] = {}
_stt_load_lock = threading.Lock()
_stt_infer_lock = threading.Lock()

_kokoro = None
_kokoro_lock = threading.Lock()

_supertonic = None
_supertonic_lock = threading.Lock()

_piper_voice = None
_piper_voice_name: str | None = None
_piper_lock = threading.Lock()

_tts_lock = threading.Lock()


def load_stt(model_id: str):
    """Load an STT model once. Weights auto-download from Hugging Face."""
    if model_id not in STT_IDS:
        raise VoiceChatError(f"Unknown STT model: {model_id}")
    if model_id in _stt_models:
        return _stt_models[model_id]

    with _stt_load_lock:
        if model_id in _stt_models:
            return _stt_models[model_id]

        definition = STT_BY_ID[model_id]
        backend = definition["backend"]
        try:
            if backend == "moonshine":
                from moonshine_onnx import MoonshineOnnxModel

                logger.info("Loading Moonshine %s…", model_id)
                model = MoonshineOnnxModel(model_name=model_id)
            else:
                from faster_whisper import WhisperModel

                logger.info("Loading %s…", definition["label"])
                model = WhisperModel(
                    WHISPER_MODEL_SIZES[model_id],
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=max(1, min(8, (os.cpu_count() or 4))),
                    download_root=str(WHISPER_DIR),
                )
            _stt_models[model_id] = model
            logger.info("%s ready", definition["label"])
            return model
        except Exception as exc:
            raise VoiceChatError(
                f"Could not load {definition['label']}. Check your internet "
                f"connection and try again. ({exc})",
                status_code=502,
            ) from exc


def transcribe(
    audio_path: str | Path, model_id: str = DEFAULT_STT_MODEL
) -> tuple[str, dict]:
    """Convert an audio file to text and return (text, timing metadata)."""
    if model_id not in STT_IDS:
        raise VoiceChatError(f"Unknown STT model: {model_id}")

    load_started = time.perf_counter()
    model = load_stt(model_id)
    load_seconds = time.perf_counter() - load_started
    backend = STT_BY_ID[model_id]["backend"]
    meta: dict = {
        "backend": backend,
        "load_seconds": round(load_seconds, 3),
    }

    infer_started = time.perf_counter()
    try:
        with _stt_infer_lock:
            if backend == "moonshine":
                from moonshine_onnx import transcribe as moonshine_transcribe

                result = moonshine_transcribe(str(audio_path), model=model)
                # useful-moonshine-onnx returns a list, one transcript per clip.
                if isinstance(result, (list, tuple)):
                    text = result[0] if result else ""
                else:  # older versions returned a plain string
                    text = result
                meta["language"] = "en"
                meta["language_probability"] = None
            else:
                segments, info = model.transcribe(
                    str(audio_path),
                    beam_size=5,
                    vad_filter=True,
                    condition_on_previous_text=False,
                )
                text = " ".join(segment.text.strip() for segment in segments)
                meta["language"] = info.language
                meta["language_probability"] = round(
                    float(info.language_probability), 3
                )
                logger.info(
                    "Whisper detected %s (%.0f%% confidence)",
                    info.language,
                    info.language_probability * 100,
                )
    except VoiceChatError:
        raise
    except Exception as exc:
        raise VoiceChatError(
            "Could not transcribe that audio. Try a WAV or MP3 file. "
            f"({exc})"
        ) from exc

    meta["infer_seconds"] = round(time.perf_counter() - infer_started, 3)
    return " ".join(str(text).split()), meta


def _download_file(url: str, dest: Path) -> Path:
    """Download to a .part file, verify the size, then move into place."""
    if dest.is_file() and dest.stat().st_size > 1024:
        return dest

    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    part.unlink(missing_ok=True)
    logger.info("Downloading %s", url)

    request = urllib.request.Request(
        url, headers={"User-Agent": "voice-chat-mvp/1.0"}
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            raw_length = response.headers.get("Content-Length")
            expected = int(raw_length) if raw_length and raw_length.isdigit() else None
            with part.open("wb") as handle:
                shutil.copyfileobj(response, handle, length=1024 * 1024)
    except Exception:
        part.unlink(missing_ok=True)
        raise

    size = part.stat().st_size
    if size < 1024 or (expected is not None and size != expected):
        part.unlink(missing_ok=True)
        raise VoiceChatError(
            f"Incomplete model download ({size} of {expected} bytes). "
            "Check your connection and try again.",
            status_code=502,
        )

    part.replace(dest)
    logger.info("Saved %s (%.0f MB)", dest.name, size / 1_000_000)
    return dest


def load_kokoro():
    """Load Kokoro ONNX, downloading the v1.0 model files on first use."""
    global _kokoro
    if _kokoro is None:
        with _kokoro_lock:
            if _kokoro is None:
                kokoro_dir = MODEL_DIR / "kokoro"
                model_path = _download_file(
                    KOKORO_MODEL_URL, kokoro_dir / "kokoro-v1.0.onnx"
                )
                voices_path = _download_file(
                    KOKORO_VOICES_URL, kokoro_dir / "voices-v1.0.bin"
                )
                try:
                    from kokoro_onnx import Kokoro

                    logger.info("Loading Kokoro v1.0…")
                    _kokoro = Kokoro(str(model_path), str(voices_path))
                    logger.info("Kokoro ready")
                except Exception as exc:
                    raise VoiceChatError(
                        "Could not load Kokoro. Delete ./models/kokoro and try "
                        f"again. ({exc})",
                        status_code=502,
                    ) from exc
    return _kokoro


def load_supertonic():
    """Load Supertonic 3, downloading its ONNX assets on first use."""
    global _supertonic
    if _supertonic is None:
        with _supertonic_lock:
            if _supertonic is None:
                try:
                    from supertonic import TTS

                    logger.info("Loading Supertonic 3…")
                    _supertonic = TTS(
                        model_dir=str(SUPERTONIC_DIR),
                        auto_download=True,
                    )
                    logger.info("Supertonic 3 ready")
                except Exception as exc:
                    raise VoiceChatError(
                        "Could not load Supertonic 3. Delete ./models/supertonic "
                        f"and try again. ({exc})",
                        status_code=502,
                    ) from exc
    return _supertonic


def _piper_base(voice_name: str) -> str:
    try:
        lang, rest = voice_name.split("-", 1)
        name, quality = rest.rsplit("-", 1)
    except ValueError as exc:
        raise VoiceChatError(
            f"Invalid Piper voice name '{voice_name}'. "
            "Expected e.g. en_US-lessac-medium."
        ) from exc
    family = lang.split("_")[0]
    return f"{family}/{lang}/{name}/{quality}/{voice_name}"


def _hf_path(
    repo_id: str, filename: str, cache_dir: str | None = None
) -> Path | None:
    try:
        from huggingface_hub import try_to_load_from_cache

        path = try_to_load_from_cache(
            repo_id, filename, cache_dir=cache_dir
        )
        if isinstance(path, str):
            candidate = Path(path)
            if candidate.is_file():
                return candidate
    except Exception:
        pass
    return None


def _hf_cached(
    repo_id: str, filename: str, cache_dir: str | None = None
) -> bool:
    return _hf_path(repo_id, filename, cache_dir) is not None


def _size_mb(paths: list[Path | None]) -> float:
    total = sum(
        path.stat().st_size for path in paths if path is not None and path.is_file()
    )
    return round(total / 1_048_576, 1) if total else 0.0


def _stt_model_size_mb(model_id: str) -> float:
    definition = STT_BY_ID.get(model_id)
    if definition is None:
        return 0.0
    if definition["backend"] == "whisper":
        path = _hf_path(
            WHISPER_REPOS[model_id],
            "model.bin",
            cache_dir=str(WHISPER_DIR),
        )
        return _size_mb([path])

    name = model_id.split("/")[-1]
    base = f"onnx/merged/{name}/float"
    for repo in ("UsefulSensors/moonshine", "moonshine-ai/moonshine"):
        encoder = _hf_path(repo, f"{base}/encoder_model.onnx")
        decoder = _hf_path(repo, f"{base}/decoder_model_merged.onnx")
        if encoder and decoder:
            return _size_mb([encoder, decoder])
    return 0.0


def _stt_cached(model_id: str) -> bool:
    definition = STT_BY_ID.get(model_id)
    if definition is None:
        return False
    if definition["backend"] == "whisper":
        return _hf_cached(
            WHISPER_REPOS[model_id],
            "model.bin",
            cache_dir=str(WHISPER_DIR),
        )
    name = model_id.split("/")[-1]
    base = f"onnx/merged/{name}/float"
    for repo in ("UsefulSensors/moonshine", "moonshine-ai/moonshine"):
        if _hf_cached(repo, f"{base}/encoder_model.onnx") and _hf_cached(
            repo, f"{base}/decoder_model_merged.onnx"
        ):
            return True
    return False


def _kokoro_cached() -> bool:
    directory = MODEL_DIR / "kokoro"
    return (directory / "kokoro-v1.0.onnx").is_file() and (
        directory / "voices-v1.0.bin"
    ).is_file()


def _supertonic_cached() -> bool:
    return (
        (SUPERTONIC_DIR / "config.json").is_file()
        and (SUPERTONIC_DIR / "onnx" / "tts.json").is_file()
        and (SUPERTONIC_DIR / "voice_styles" / "F1.json").is_file()
    )


def _tts_model_size_mb(engine: str, voice: str) -> float:
    if engine == "kokoro":
        directory = MODEL_DIR / "kokoro"
        return _size_mb(
            [
                directory / "kokoro-v1.0.onnx",
                directory / "voices-v1.0.bin",
            ]
        )
    if engine == "supertonic":
        if not SUPERTONIC_DIR.is_dir():
            return 0.0
        total = sum(
            path.stat().st_size
            for path in SUPERTONIC_DIR.rglob("*")
            if path.is_file()
        )
        return round(total / 1_048_576, 1) if total else 0.0
    if engine == "piper":
        try:
            base = _piper_base(voice)
        except VoiceChatError:
            return 0.0
        return _size_mb(
            [
                _hf_path("rhasspy/piper-voices", f"{base}.onnx"),
                _hf_path("rhasspy/piper-voices", f"{base}.onnx.json"),
            ]
        )
    return 0.0


def _audio_duration(path: Path) -> float:
    try:
        return float(sf.info(str(path)).duration)
    except Exception:
        pass
    try:
        import librosa

        return float(librosa.get_duration(path=str(path)))
    except Exception:
        return 0.0


def _piper_cached(voice_name: str) -> bool:
    try:
        base = _piper_base(voice_name)
    except VoiceChatError:
        return False
    return _hf_cached(
        "rhasspy/piper-voices", f"{base}.onnx"
    ) and _hf_cached("rhasspy/piper-voices", f"{base}.onnx.json")


def _piper_paths(voice_name: str) -> tuple[Path, Path]:
    """Download a Piper voice from Hugging Face with integrity checks."""
    base = _piper_base(voice_name)
    try:
        from huggingface_hub import hf_hub_download

        logger.info("Fetching Piper voice %s…", voice_name)
        model_path = hf_hub_download(
            repo_id="rhasspy/piper-voices", filename=f"{base}.onnx"
        )
        config_path = hf_hub_download(
            repo_id="rhasspy/piper-voices", filename=f"{base}.onnx.json"
        )
    except Exception as exc:
        raise VoiceChatError(
            f"Could not download Piper voice '{voice_name}'. "
            f"Check the voice name and your connection. ({exc})",
            status_code=502,
        ) from exc
    return Path(model_path), Path(config_path)


def load_piper(voice_name: str):
    """Load (and cache) one Piper voice."""
    global _piper_voice, _piper_voice_name
    if _piper_voice is None or _piper_voice_name != voice_name:
        with _piper_lock:
            if _piper_voice is None or _piper_voice_name != voice_name:
                model_path, config_path = _piper_paths(voice_name)
                try:
                    from piper import PiperVoice

                    logger.info("Loading Piper voice %s…", voice_name)
                    _piper_voice = PiperVoice.load(
                        str(model_path), config_path=str(config_path)
                    )
                    _piper_voice_name = voice_name
                    logger.info("Piper voice %s ready", voice_name)
                except Exception as exc:
                    raise VoiceChatError(
                        f"Could not load Piper voice '{voice_name}'. "
                        f"Delete ./models/huggingface and try again. ({exc})",
                        status_code=502,
                    ) from exc
    return _piper_voice


# ---------------------------------------------------------------------------
# Speech helpers
# ---------------------------------------------------------------------------
_FENCED_CODE = re.compile(r"```.*?```", re.DOTALL)
_MARKDOWN_LINK = re.compile(r"\[([^\]]+)\]\([^)]+\)")
_URL = re.compile(r"https?://\S+")
_BULLET = re.compile(r"^\s*[-*•]\s+", re.MULTILINE)


def speech_text(text: str) -> str:
    """Strip things that sound terrible when read aloud, and cap the length."""
    text = _FENCED_CODE.sub(" ", text or "")
    text = _MARKDOWN_LINK.sub(r"\1", text)
    text = _URL.sub(" ", text)
    text = re.sub(r"[*_#>`~]", "", text)
    text = _BULLET.sub("", text)
    text = re.sub(r"\s+", " ", text).strip()

    if len(text) > MAX_SPEECH_CHARS:
        cut = text[:MAX_SPEECH_CHARS]
        end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
        text = cut[: end + 1] if end >= 200 else cut.rstrip() + "…"
    return text


def synthesize(
    text: str, engine: str = "kokoro", voice: str = "af_heart"
) -> tuple[Path, float, str, dict]:
    """Generate a WAV and return (path, duration, spoken_text, timing metadata)."""
    if engine not in TTS_ENGINE_IDS:
        raise VoiceChatError(f"Unknown TTS engine: {engine}")
    if voice not in TTS_VOICE_IDS[engine]:
        raise VoiceChatError(f"Unknown {engine} voice: {voice}")

    spoken = speech_text(text)
    if not spoken:
        raise VoiceChatError("There is nothing to speak.")

    out_path = AUDIO_DIR / f"reply-{uuid.uuid4().hex[:12]}.wav"
    load_seconds = 0.0
    synth_seconds = 0.0
    sample_rate = 0

    with _tts_lock:
        try:
            load_started = time.perf_counter()
            if engine == "kokoro":
                kokoro = load_kokoro()
            elif engine == "supertonic":
                supertonic = load_supertonic()
            else:
                piper_voice = load_piper(voice)
            load_seconds = time.perf_counter() - load_started

            synth_started = time.perf_counter()
            if engine == "kokoro":
                lang = "en-gb" if voice.startswith(("bf_", "bm_")) else "en-us"
                samples, sample_rate = kokoro.create(
                    spoken, voice=voice, speed=1.0, lang=lang
                )
                sf.write(str(out_path), samples, sample_rate)
            elif engine == "supertonic":
                style = supertonic.get_voice_style(voice)
                samples, _ = supertonic.synthesize(
                    spoken,
                    voice_style=style,
                    lang="en",
                    total_steps=8,
                    speed=1.05,
                )
                supertonic.save_audio(samples, str(out_path))
            else:
                with wave.open(str(out_path), "wb") as wav_file:
                    piper_voice.synthesize_wav(spoken, wav_file)
            synth_seconds = time.perf_counter() - synth_started
        except VoiceChatError:
            raise
        except Exception as exc:
            raise VoiceChatError(
                f"Voice synthesis failed ({engine}): {exc}", status_code=502
            ) from exc

    if not out_path.is_file() or out_path.stat().st_size < 1024:
        raise VoiceChatError("Voice synthesis produced no audio.", status_code=502)

    try:
        info = sf.info(str(out_path))
        duration = float(info.duration)
        sample_rate = int(info.samplerate)
    except Exception:
        duration = 0.0

    meta = {
        "engine": engine,
        "voice": voice,
        "load_seconds": round(load_seconds, 3),
        "synth_seconds": round(synth_seconds, 3),
        "sample_rate": sample_rate,
    }
    return out_path, duration, spoken, meta


# ---------------------------------------------------------------------------
# Cloud LLM
# ---------------------------------------------------------------------------
def _format_llm_error(exc: Exception) -> str:
    status = getattr(exc, "status_code", None)
    if status == 401:
        return "Authentication failed. Check your API key."
    if status == 403:
        return "The API key is not allowed to use this model."
    if status == 404:
        return "Endpoint or model not found. Check the Base URL and Model fields."
    if status == 429:
        return "Rate limited by the provider. Wait a moment and try again."

    message = str(exc)
    lower = message.lower()
    if "model is unavailable" in lower:
        return (
            "The provider says this model is unavailable. For OpenCode Go, try "
            "deepseek-v4.1-flash (or deepseek-v4-pro) in Settings."
        )
    if "missing x-opencode-session" in lower:
        return (
            "The provider requires an OpenCode session header. Restart the app "
            "with the latest backend and try again."
        )
    if "timed out" in lower or "timeout" in lower:
        return "The model took too long to respond. Try again."
    if "connect" in lower or "network" in lower or "dns" in lower:
        return "Could not reach the API. Check your internet connection and Base URL."
    return f"LLM request failed: {message[:300]}"


_DEFAULT_SESSION_ID = f"ses_{uuid.uuid4().hex}"


def _session_id(value: str | None) -> str:
    """Keep session IDs safe for an HTTP header."""
    cleaned = re.sub(r"[^A-Za-z0-9._:-]+", "", (value or "").strip())[:128]
    return cleaned or _DEFAULT_SESSION_ID


def chat_llm(
    message: str,
    history: list[dict],
    api_key: str | None,
    base_url: str = DEFAULT_BASE_URL,
    model: str = DEFAULT_MODEL,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
    session_id: str | None = None,
) -> str:
    """Send a message to an OpenAI-compatible endpoint and return the reply."""
    key = (api_key or "").strip() or os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if not key:
        raise VoiceChatError(
            "Add your API key in Settings, or set DEEPSEEK_API_KEY before starting."
        )

    url = (base_url or DEFAULT_BASE_URL).strip()
    if not url.startswith(("http://", "https://")):
        raise VoiceChatError("Base URL must start with http:// or https://.")

    model_name = (model or DEFAULT_MODEL).strip()
    if not model_name:
        raise VoiceChatError("Enter a model name in Settings.")

    messages = [
        {
            "role": "system",
            "content": (system_prompt or DEFAULT_SYSTEM_PROMPT).strip(),
        }
    ]
    for item in (history or [])[-MAX_HISTORY_MESSAGES:]:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role in {"user", "assistant"} and content and not content.startswith("⚠️"):
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": message})

    # OpenCode Go requires a stable session ID for routing and prompt caching.
    # The same headers are harmless for other OpenAI-compatible providers.
    headers = {
        "User-Agent": "voice-chat-mvp/1.0",
        "x-opencode-session": _session_id(session_id),
    }

    try:
        client = OpenAI(
            api_key=key,
            base_url=url,
            timeout=90.0,
            max_retries=0,
            default_headers=headers,
        )
        response = client.chat.completions.create(
            model=model_name,
            messages=messages,
            stream=False,
            extra_headers=headers,
        )
        content = (response.choices[0].message.content or "").strip()
    except Exception as exc:
        raise VoiceChatError(_format_llm_error(exc), status_code=502) from exc

    if not content:
        raise VoiceChatError("The model returned an empty reply.", status_code=502)
    return content


# ---------------------------------------------------------------------------
# API models
# ---------------------------------------------------------------------------
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(default="", max_length=16_000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=16_000)
    history: list[ChatMessage] = Field(default_factory=list)
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None
    system_prompt: str | None = Field(default=None, max_length=8_000)
    session_id: str | None = Field(default=None, max_length=128)


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=16_000)
    engine: Literal["kokoro", "supertonic", "piper"] = "kokoro"
    voice: str = "af_heart"


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(title="Voice Chat MVP", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(VoiceChatError)
async def voice_chat_error_handler(_request, exc: VoiceChatError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message},
    )


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/config")
def config():
    return {
        "base_url": DEFAULT_BASE_URL,
        "model": DEFAULT_MODEL,
        "system_prompt": DEFAULT_SYSTEM_PROMPT,
        "has_server_key": bool(os.environ.get("DEEPSEEK_API_KEY", "").strip()),
        "stt_model": DEFAULT_STT_MODEL,
        "tts_engine": DEFAULT_TTS_ENGINE,
        "tts_voice": DEFAULT_TTS_VOICE,
        "model_dir": str(MODEL_DIR),
        "max_recording_seconds": 60,
    }


@app.get("/api/models")
def models():
    stt = [
        {
            **model,
            "loaded": model["id"] in _stt_models,
            "cached": _stt_cached(model["id"]),
        }
        for model in STT_MODELS
    ]

    tts = []
    for engine in TTS_ENGINES:
        if engine["id"] == "kokoro":
            engine_loaded = _kokoro is not None
            engine_cached = _kokoro_cached()
            loaded_voice = None
            voices = [
                {
                    **voice,
                    "loaded": engine_loaded,
                    "cached": engine_cached,
                }
                for voice in engine["voices"]
            ]
        elif engine["id"] == "supertonic":
            engine_loaded = _supertonic is not None
            engine_cached = _supertonic_cached()
            loaded_voice = None
            voices = [
                {
                    **voice,
                    "loaded": engine_loaded,
                    "cached": engine_cached,
                }
                for voice in engine["voices"]
            ]
        else:
            engine_loaded = _piper_voice_name is not None
            loaded_voice = _piper_voice_name
            voices = [
                {
                    **voice,
                    "loaded": _piper_voice_name == voice["id"],
                    "cached": _piper_cached(voice["id"]),
                }
                for voice in engine["voices"]
            ]
            engine_cached = any(voice["cached"] for voice in voices)
        tts.append(
            {
                **engine,
                "loaded": engine_loaded,
                "cached": engine_cached,
                "loaded_voice": loaded_voice,
                "voices": voices,
            }
        )

    return {
        "stt": stt,
        "tts": tts,
        "defaults": {
            "stt": DEFAULT_STT_MODEL,
            "tts_engine": DEFAULT_TTS_ENGINE,
            "tts_voice": DEFAULT_TTS_VOICE,
        },
        "model_dir": str(MODEL_DIR),
    }


@app.post("/api/chat")
def chat(request: ChatRequest):
    history = [message.model_dump() for message in request.history]
    reply = chat_llm(
        request.message,
        history,
        request.api_key,
        request.base_url or DEFAULT_BASE_URL,
        request.model or DEFAULT_MODEL,
        request.system_prompt or DEFAULT_SYSTEM_PROMPT,
        request.session_id,
    )
    return {"reply": reply, "model": request.model or DEFAULT_MODEL}


@app.post("/api/tts")
def tts(request: TTSRequest):
    with ResourceSampler() as sampler:
        path, duration, spoken, meta = synthesize(
            request.text, engine=request.engine, voice=request.voice
        )

    metrics = {
        **meta,
        **sampler.metrics(),
        "audio_seconds": round(duration, 2),
        "model_size_mb": _tts_model_size_mb(request.engine, request.voice),
    }
    synth_seconds = meta.get("synth_seconds", 0)
    if duration > 0 and synth_seconds > 0:
        metrics["rtf"] = round(synth_seconds / duration, 3)
        metrics["realtime_factor"] = round(duration / synth_seconds, 1)

    return {
        "url": f"/api/audio/{path.name}",
        "duration": round(duration, 2),
        "engine": request.engine,
        "voice": request.voice,
        "spoken_text": spoken,
        "metrics": metrics,
    }


@app.get("/api/audio/{filename}")
def audio(filename: str):
    if Path(filename).name != filename or not filename.endswith(".wav"):
        raise HTTPException(status_code=404, detail="Audio not found.")
    path = AUDIO_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Audio not found.")
    return FileResponse(
        path,
        media_type="audio/wav",
        headers={"Cache-Control": "private, max-age=86400"},
    )


@app.post("/api/stt")
async def stt(
    audio: UploadFile = File(...),
    model: str = Form(DEFAULT_STT_MODEL),
):
    if model not in STT_IDS:
        raise VoiceChatError(f"Unknown STT model: {model}")

    suffix = Path(audio.filename or "recording.wav").suffix.lower()
    if suffix not in {
        ".wav",
        ".mp3",
        ".m4a",
        ".mp4",
        ".webm",
        ".ogg",
        ".flac",
        ".aiff",
        ".aif",
    }:
        suffix = ".wav"

    contents = await audio.read(MAX_AUDIO_BYTES + 1)
    await audio.close()
    if not contents:
        raise VoiceChatError("The uploaded audio file is empty.")
    if len(contents) > MAX_AUDIO_BYTES:
        raise VoiceChatError("Audio is too large. Keep it under 25 MB.", status_code=413)

    fd, temp_name = tempfile.mkstemp(suffix=suffix, dir=str(MODEL_DIR))
    temp_path = Path(temp_name)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(contents)
        audio_seconds = _audio_duration(temp_path)
        with ResourceSampler() as sampler:
            text, meta = await run_in_threadpool(transcribe, temp_path, model)
        metrics = {
            **meta,
            **sampler.metrics(),
            "audio_seconds": round(audio_seconds, 2),
            "model_size_mb": _stt_model_size_mb(model),
        }
        infer_seconds = meta.get("infer_seconds", 0)
        if audio_seconds > 0 and infer_seconds > 0:
            metrics["rtf"] = round(infer_seconds / audio_seconds, 3)
            metrics["realtime_factor"] = round(
                audio_seconds / infer_seconds, 1
            )
    finally:
        temp_path.unlink(missing_ok=True)

    return {"text": text, "model": model, "metrics": metrics}


# ---------------------------------------------------------------------------
# Static frontend
# ---------------------------------------------------------------------------
DIST_DIR = ROOT / "web" / "dist"
ASSETS_DIR = DIST_DIR / "assets"
if ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    if path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found.")

    index = DIST_DIR / "index.html"
    if not index.is_file():
        return JSONResponse(
            {
                "detail": (
                    "The frontend has not been built yet. Run "
                    "`cd web && npm install && npm run build`, then restart."
                )
            },
            status_code=503,
        )

    if path:
        candidate = (DIST_DIR / path).resolve()
        try:
            candidate.relative_to(DIST_DIR.resolve())
        except ValueError:
            candidate = index
        if candidate.is_file():
            return FileResponse(candidate)

    return FileResponse(index)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=os.environ.get("VOICE_CHAT_HOST", "127.0.0.1"),
        port=int(os.environ.get("VOICE_CHAT_PORT", "7860")),
        log_level="info",
    )
