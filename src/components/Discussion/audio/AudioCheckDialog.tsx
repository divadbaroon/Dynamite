"use client"

import { useEffect, useRef, useState } from "react"
import { Mic, Play, Square, AlertTriangle, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"

const RECORD_DURATION_MS = 4000

type CheckState = "idle" | "recording" | "reviewing"

interface AudioCheckDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

// Lets a student hear exactly what their own microphone picks up, before or
// during a discussion. This is the most direct way to catch room echo /
// Zoom-bleed / background noise: if it's audible in the mic, it'll be
// audible in the playback, no analysis needed to make that judgment call.
// The live level meter (AnalyserNode) is a secondary, faster signal for
// "is my mic even picking anything up at all."
export default function AudioCheckDialog({ open, onOpenChange }: AudioCheckDialogProps) {
  const [state, setState] = useState<CheckState>("idle")
  const [level, setLevel] = useState(0)
  const [peakLevel, setPeakLevel] = useState(0)
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const rafRef = useRef<number | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cleanupStream = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current)
    stopTimeoutRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    audioContextRef.current?.close().catch(() => {})
    audioContextRef.current = null
    analyserRef.current = null
  }

  useEffect(() => {
    if (!open) {
      cleanupStream()
      setState("idle")
      setLevel(0)
      setPeakLevel(0)
      setError(null)
      if (playbackUrl) {
        URL.revokeObjectURL(playbackUrl)
        setPlaybackUrl(null)
      }
    }
    // Only cleanup on close - the recording flow manages its own lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const runLevelMeter = () => {
    const analyser = analyserRef.current
    if (!analyser) return

    const data = new Uint8Array(analyser.frequencyBinCount)
    const tick = () => {
      analyser.getByteTimeDomainData(data)
      let sumSquares = 0
      for (let i = 0; i < data.length; i++) {
        const normalized = (data[i] - 128) / 128
        sumSquares += normalized * normalized
      }
      const rms = Math.sqrt(sumSquares / data.length)
      const normalizedLevel = Math.min(1, rms * 4) // scale up - raw RMS is quiet
      setLevel(normalizedLevel)
      setPeakLevel((prev) => Math.max(prev, normalizedLevel))
      rafRef.current = requestAnimationFrame(tick)
    }
    tick()
  }

  const startCheck = async () => {
    setError(null)
    setPeakLevel(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true },
      })
      streamRef.current = stream

      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const audioContext = new AudioContextCtor()
      audioContextRef.current = audioContext
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 2048
      source.connect(analyser)
      analyserRef.current = analyser
      runLevelMeter()

      chunksRef.current = []
      const recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" })
        setPlaybackUrl(URL.createObjectURL(blob))
        setState("reviewing")
        cleanupStream()
      }
      recorderRef.current = recorder
      recorder.start()
      setState("recording")

      stopTimeoutRef.current = setTimeout(() => {
        if (recorderRef.current?.state === "recording") {
          recorderRef.current.stop()
        }
      }, RECORD_DURATION_MS)
    } catch {
      setError("Couldn't access your microphone. Check your browser's site permissions and try again.")
      cleanupStream()
      setState("idle")
    }
  }

  const stopEarly = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop()
    }
  }

  const reset = () => {
    if (playbackUrl) URL.revokeObjectURL(playbackUrl)
    setPlaybackUrl(null)
    setPeakLevel(0)
    setState("idle")
  }

  const guidance = (() => {
    if (state !== "reviewing") return null
    if (peakLevel < 0.04) {
      return {
        icon: <AlertTriangle className="h-4 w-4 text-amber-500" />,
        text: "Barely any sound was picked up - check that the right microphone is selected in your browser/OS settings.",
      }
    }
    if (peakLevel > 0.85) {
      return {
        icon: <AlertTriangle className="h-4 w-4 text-amber-500" />,
        text: "Audio levels were very high - if that's background noise or another call's audio rather than your own voice, try muting other audio sources or switching to headphones.",
      }
    }
    return {
      icon: <CheckCircle2 className="h-4 w-4 text-green-600" />,
      text: "Levels look reasonable. Listen to the playback below - if you can hear anything other than your own voice clearly (echo, other people, music, etc.), that's what your groupmates will hear too.",
    }
  })()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Audio Check</DialogTitle>
          <DialogDescription>
            Record a few seconds and play it back to check your microphone for background noise, echo, or audio bleeding in from another call.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && <p className="text-sm text-red-600">{error}</p>}

          {state === "idle" && (
            <Button onClick={startCheck} className="w-full">
              <Mic className="mr-2 h-4 w-4" />
              Start {RECORD_DURATION_MS / 1000}s test
            </Button>
          )}

          {state === "recording" && (
            <div className="space-y-3">
              <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-[width] duration-75"
                  style={{ width: `${Math.round(level * 100)}%` }}
                />
              </div>
              <p className="text-center text-sm text-muted-foreground">Recording... speak normally</p>
              <Button onClick={stopEarly} variant="outline" className="w-full">
                <Square className="mr-2 h-4 w-4" />
                Stop early
              </Button>
            </div>
          )}

          {state === "reviewing" && playbackUrl && (
            <div className="space-y-3">
              {guidance && (
                <div className="flex items-start gap-2 rounded-md bg-secondary/40 p-3 text-sm">
                  {guidance.icon}
                  <span>{guidance.text}</span>
                </div>
              )}
              <audio controls src={playbackUrl} className="w-full">
                <Play className="h-4 w-4" />
              </audio>
              <Button onClick={reset} variant="outline" className="w-full">
                Test again
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
