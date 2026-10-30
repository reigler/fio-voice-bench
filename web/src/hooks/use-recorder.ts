import { useCallback, useEffect, useRef, useState } from "react"

import { encodeWav } from "@/lib/audio"

export type RecorderPhase = "idle" | "requesting" | "recording" | "stopping"

interface UseRecorderOptions {
  maxSeconds?: number
  onMaxDuration?: (blob: Blob) => void
}

interface AudioContextWindow extends Window {
  webkitAudioContext?: typeof AudioContext
}

export function useRecorder({
  maxSeconds = 60,
  onMaxDuration,
}: UseRecorderOptions = {}) {
  const [phase, setPhase] = useState<RecorderPhase>("idle")
  const [seconds, setSeconds] = useState(0)

  const streamRef = useRef<MediaStream | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const gainRef = useRef<GainNode | null>(null)
  const chunksRef = useRef<Float32Array[]>([])
  const sampleRateRef = useRef(48_000)
  const timerRef = useRef<number | null>(null)
  const startedAtRef = useRef(0)
  const recordingRef = useRef(false)
  const requestingRef = useRef(false)
  const requestIdRef = useRef(0)

  const onMaxDurationRef = useRef(onMaxDuration)
  useEffect(() => {
    onMaxDurationRef.current = onMaxDuration
  }, [onMaxDuration])

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    processorRef.current?.disconnect()
    sourceRef.current?.disconnect()
    gainRef.current?.disconnect()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    if (contextRef.current) {
      void contextRef.current.close().catch(() => undefined)
    }
    processorRef.current = null
    sourceRef.current = null
    gainRef.current = null
    streamRef.current = null
    contextRef.current = null
  }, [])

  const stop = useCallback(async (): Promise<Blob | null> => {
    if (!recordingRef.current) return null
    recordingRef.current = false
    setPhase("stopping")

    const chunks = chunksRef.current
    const sampleRate = sampleRateRef.current
    cleanup()
    chunksRef.current = []
    setSeconds(0)
    setPhase("idle")

    if (!chunks.length) return null
    return encodeWav(chunks, sampleRate)
  }, [cleanup])

  const stopRef = useRef(stop)
  useEffect(() => {
    stopRef.current = stop
  }, [stop])

  const start = useCallback(async () => {
    if (recordingRef.current || requestingRef.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Recording needs microphone access in a secure context. Open the app on localhost or use an audio upload.",
      )
    }

    requestingRef.current = true
    const requestId = ++requestIdRef.current
    setPhase("requesting")

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })

      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        setPhase("idle")
        return
      }

      const AudioContextClass =
        window.AudioContext ??
        (window as AudioContextWindow).webkitAudioContext
      if (!AudioContextClass) {
        stream.getTracks().forEach((track) => track.stop())
        throw new Error("This browser does not support audio recording.")
      }

      const context = new AudioContextClass()
      await context.resume()

      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        void context.close().catch(() => undefined)
        setPhase("idle")
        return
      }

      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(4096, 1, 1)
      const gain = context.createGain()
      gain.gain.value = 0

      chunksRef.current = []
      sampleRateRef.current = context.sampleRate
      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        if (!recordingRef.current) return
        chunksRef.current.push(
          new Float32Array(event.inputBuffer.getChannelData(0)),
        )
      }

      source.connect(processor)
      processor.connect(gain)
      gain.connect(context.destination)

      streamRef.current = stream
      contextRef.current = context
      sourceRef.current = source
      processorRef.current = processor
      gainRef.current = gain

      recordingRef.current = true
      startedAtRef.current = performance.now()
      setSeconds(0)
      setPhase("recording")

      timerRef.current = window.setInterval(() => {
        if (!recordingRef.current) return
        const elapsed = (performance.now() - startedAtRef.current) / 1000
        setSeconds(elapsed)

        if (elapsed >= maxSeconds) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current)
            timerRef.current = null
          }
          void stopRef.current().then((blob) => {
            if (blob) onMaxDurationRef.current?.(blob)
          })
        }
      }, 200)
    } catch (error) {
      cleanup()
      recordingRef.current = false
      setPhase("idle")
      setSeconds(0)
      if (requestId !== requestIdRef.current) return
      throw new Error(microphoneErrorMessage(error))
    } finally {
      requestingRef.current = false
    }
  }, [cleanup, maxSeconds])

  const cancel = useCallback(() => {
    requestIdRef.current += 1
    requestingRef.current = false
    recordingRef.current = false
    cleanup()
    chunksRef.current = []
    setSeconds(0)
    setPhase("idle")
  }, [cleanup])

  useEffect(() => {
    return () => {
      requestIdRef.current += 1
      recordingRef.current = false
      cleanup()
    }
  }, [cleanup])

  return {
    phase,
    seconds,
    isRecording: phase === "recording",
    isBusy: phase === "requesting" || phase === "stopping",
    start,
    stop,
    cancel,
  }
}

export type Recorder = ReturnType<typeof useRecorder>

function microphoneErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Microphone permission was denied. Allow it in your browser, or upload an audio file instead."
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No microphone found. You can upload an audio file instead."
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "The microphone is busy in another app. Close it and try again."
    }
  }
  if (error instanceof Error && error.message) return error.message
  return "Could not start recording."
}
