import { Play } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Diagnostics } from "@/lib/types"
import { cn } from "@/lib/utils"

export interface BenchmarkRow {
  id: string
  label: string
  detail?: string
  metrics?: Diagnostics
  text?: string
  url?: string
  error?: string
}

interface DiagnosticsPanelProps {
  metrics?: Diagnostics
  kind: "stt" | "tts"
}

export function DiagnosticsPanel({ metrics, kind }: DiagnosticsPanelProps) {
  if (!metrics) return null

  const latency =
    kind === "stt" ? metrics.infer_seconds : metrics.synth_seconds
  const rtf = metrics.rtf
  const rtfClass =
    rtf == null
      ? ""
      : rtf < 0.5
        ? "text-emerald-600 dark:text-emerald-400"
        : rtf < 1
          ? "text-amber-600 dark:text-amber-400"
          : "text-destructive"

  const tiles: Array<{
    label: string
    value: string
    className?: string
    title?: string
  }> = [
    { label: "Load", value: formatSeconds(metrics.load_seconds) },
    {
      label: kind === "stt" ? "Transcribe" : "Synthesize",
      value: formatSeconds(latency),
    },
    {
      label: "RTF",
      value: formatRtf(rtf),
      className: rtfClass,
      title:
        "Processing time ÷ audio length. Below 1× is faster than realtime.",
    },
    {
      label: "Realtime",
      value:
        metrics.realtime_factor == null
          ? "—"
          : `${metrics.realtime_factor.toFixed(1)}×`,
      title: "How many seconds of audio are produced/transcribed per second of compute.",
    },
    {
      label: "Peak RAM",
      value: formatMb(metrics.peak_rss_mb),
      title: "Whole app process RSS, including model and ONNX runtimes.",
    },
    {
      label: "RAM Δ",
      value: formatMb(metrics.rss_delta_mb),
      title:
        "Incremental process memory added by this run. Zero means the model was already loaded.",
    },
    {
      label: "Model size",
      value: formatMb(metrics.model_size_mb),
      title: "Files on disk for this model.",
    },
    {
      label: "CPU",
      value:
        metrics.cpu_percent == null
          ? "—"
          : `${Math.round(metrics.cpu_percent)}%`,
      title: "Average process CPU utilization; can exceed 100% on multicore machines.",
    },
  ]

  if (kind === "stt" && metrics.language) {
    tiles.push({
      label: "Language",
      value:
        metrics.language_probability == null
          ? metrics.language
          : `${metrics.language} · ${Math.round(metrics.language_probability * 100)}%`,
    })
  }
  if (kind === "tts") {
    tiles.push({
      label: "Sample rate",
      value:
        metrics.sample_rate == null
          ? "—"
          : `${(metrics.sample_rate / 1000).toFixed(1)} kHz`,
    })
  }

  return (
    <div className="rounded-xl border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Run diagnostics
        </span>
        <span className="text-[10px] text-muted-foreground/70">
          measured on this computer
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-lg border border-border/60 bg-background/70 px-2.5 py-2"
            title={tile.title}
          >
            <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
              {tile.label}
            </p>
            <p
              className={cn(
                "mt-0.5 text-xs font-medium tabular-nums",
                tile.className,
              )}
            >
              {tile.value}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
        RTF below 1 means faster than realtime. Peak RAM is the whole app; RAM Δ
        is what this run added. CPU can exceed 100% because it sums cores. Mobile
        timings will be slower; use the ratios for comparison.
      </p>
    </div>
  )
}

interface BenchmarkTableProps {
  kind: "stt" | "tts"
  rows: BenchmarkRow[]
}

export function BenchmarkTable({ kind, rows }: BenchmarkTableProps) {
  if (rows.length === 0) return null

  const rtfValues = rows
    .map((row) => row.metrics?.rtf)
    .filter((value): value is number => typeof value === "number")
  const bestRtf = rtfValues.length ? Math.min(...rtfValues) : null

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b bg-muted/30 text-[9px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Load</th>
              <th className="px-3 py-2 font-medium">
                {kind === "stt" ? "Transcribe" : "Synth"}
              </th>
              <th className="px-3 py-2 font-medium">RTF</th>
              <th className="px-3 py-2 font-medium">RAM Δ</th>
              <th className="px-3 py-2 font-medium">Size</th>
              <th className="px-3 py-2 font-medium">
                {kind === "stt" ? "Language" : "Rate"}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const metrics = row.metrics
              const isFastest =
                bestRtf !== null &&
                metrics?.rtf != null &&
                metrics.rtf === bestRtf
              return (
                <tr key={row.id} className="border-b last:border-0">
                  <td className="max-w-[210px] px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{row.label}</span>
                      {isFastest ? (
                        <Badge variant="muted" className="shrink-0">
                          fastest
                        </Badge>
                      ) : null}
                      {kind === "tts" && row.url ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 shrink-0 text-muted-foreground"
                          onClick={() => {
                            void new Audio(row.url).play()
                          }}
                          aria-label={`Play ${row.label}`}
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </Button>
                      ) : null}
                    </div>
                    {row.detail ? (
                      <p className="truncate text-[10px] text-muted-foreground">
                        {row.detail}
                      </p>
                    ) : null}
                    {kind === "stt" && row.text ? (
                      <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
                        {row.text}
                      </p>
                    ) : null}
                    {row.error ? (
                      <p className="mt-0.5 text-[10px] text-destructive">
                        {row.error}
                      </p>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">
                    {formatSeconds(metrics?.load_seconds)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">
                    {formatSeconds(
                      kind === "stt"
                        ? metrics?.infer_seconds
                        : metrics?.synth_seconds,
                    )}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-3 py-2.5 font-medium tabular-nums",
                      metrics?.rtf != null && metrics.rtf < 0.5
                        ? "text-emerald-600 dark:text-emerald-400"
                        : metrics?.rtf != null && metrics.rtf < 1
                          ? "text-amber-600 dark:text-amber-400"
                          : metrics?.rtf != null
                            ? "text-destructive"
                            : "text-muted-foreground",
                    )}
                  >
                    {formatRtf(metrics?.rtf)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">
                    {formatMb(metrics?.rss_delta_mb)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">
                    {formatMb(metrics?.model_size_mb)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                    {kind === "stt"
                      ? (metrics?.language ?? "—")
                      : metrics?.sample_rate
                        ? `${(metrics.sample_rate / 1000).toFixed(1)} kHz`
                        : "—"}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Same audio/text for every row. Only cached models are included, so no
        benchmark downloads a model. Load and RAM Δ are per run in this running
        app; 0 means that model was already warm. For cold-start load/RAM
        numbers, restart the app before benchmarking. Model size is the per-model
        disk footprint. Lower RTF, RAM Δ and model size are better for mobile.
      </p>
    </div>
  )
}

function formatSeconds(value?: number) {
  return value == null ? "—" : `${value.toFixed(2)}s`
}

function formatMb(value?: number) {
  if (value == null) return "—"
  return value >= 1000
    ? `${(value / 1000).toFixed(1)} GB`
    : `${Math.round(value)} MB`
}

function formatRtf(value?: number) {
  return value == null ? "—" : `${value.toFixed(2)}×`
}
