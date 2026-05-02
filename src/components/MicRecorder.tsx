import { useState, useRef, useCallback } from "react";
import { Mic, Square, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import WaveformVisualizer from "./WaveformVisualizer";
import { motion, AnimatePresence } from "framer-motion";

interface MicRecorderProps {
  onRecordingComplete: (blob: Blob) => void;
  maxDuration?: number;
}

const MicRecorder = ({ onRecordingComplete, maxDuration = 60 }: MicRecorderProps) => {
  const [state, setState] = useState<"idle" | "recording" | "recorded">("idle");
  const [duration, setDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const blobRef = useRef<Blob | null>(null);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        blobRef.current = blob;
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorder.start();
      setState("recording");
      setDuration(0);

      timerRef.current = setInterval(() => {
        setDuration((d) => {
          if (d >= maxDuration - 1) {
            mediaRecorder.stop();
            setState("recorded");
            if (timerRef.current) clearInterval(timerRef.current);
            return maxDuration;
          }
          return d + 1;
        });
      }, 1000);
    } catch {
      console.error("Microphone access denied");
    }
  }, [maxDuration]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    if (timerRef.current) clearInterval(timerRef.current);
    setState("recorded");
  }, []);

  const reRecord = useCallback(() => {
    setAudioUrl(null);
    blobRef.current = null;
    setState("idle");
    setDuration(0);
  }, []);

  const submit = useCallback(() => {
    if (blobRef.current) {
      onRecordingComplete(blobRef.current);
      reRecord();
    }
  }, [onRecordingComplete, reRecord]);

  const formatTime = (s: number) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      <WaveformVisualizer isActive={state === "recording"} />

      <p className="text-2xl font-semibold text-foreground tabular-nums">
        {formatTime(duration)}
        <span className="text-sm text-muted-foreground font-normal ml-2">
          / {formatTime(maxDuration)}
        </span>
      </p>

      <AnimatePresence mode="wait">
        {state === "idle" && (
          <motion.div key="idle" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }}>
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/20 animate-pulse-ring" />
              <Button variant="mic" size="icon" className="w-20 h-20 relative z-10" onClick={startRecording}>
                <Mic className="!w-8 !h-8" />
              </Button>
            </div>
          </motion.div>
        )}
        {state === "recording" && (
          <motion.div key="recording" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }}>
            <Button variant="mic" size="icon" className="w-20 h-20 bg-destructive hover:bg-destructive/90" onClick={stopRecording}>
              <Square className="!w-6 !h-6 fill-current" />
            </Button>
          </motion.div>
        )}
        {state === "recorded" && (
          <motion.div key="recorded" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="flex flex-col items-center gap-4">
            {audioUrl && (
              <audio controls src={audioUrl} className="w-64" />
            )}
            <div className="flex gap-3">
              <Button variant="outline" onClick={reRecord}>
                <RotateCcw className="mr-2 h-4 w-4" /> Re-record
              </Button>
              <Button variant="hero" onClick={submit}>
                <Send className="mr-2 h-4 w-4" /> Submit
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-sm text-muted-foreground">
        {state === "idle" && "Tap the mic to start recording"}
        {state === "recording" && "Recording... Tap to stop"}
        {state === "recorded" && "Review your response"}
      </p>
    </div>
  );
};

export default MicRecorder;
