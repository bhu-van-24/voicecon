import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Mic, Square, RefreshCw, Volume2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { evaluateReadAloudDirect, ReadAloudAnalysis } from "@/lib/aiService";

const SENTENCES = [
  "The quick brown fox jumps over the lazy dog near the riverbank.",
  "Effective communication is the cornerstone of every successful professional team.",
  "She carefully arranged the documents before presenting them to the senior management.",
  "Innovation often emerges from collaboration between people with diverse backgrounds.",
  "The engineer explained the complex algorithm using simple, relatable examples.",
  "Maintaining a healthy work-life balance improves both productivity and well-being.",
  "The committee unanimously approved the proposal after a thorough discussion.",
  "Punctuality and preparation are essential qualities expected in every meeting.",
  "Curiosity, persistence, and humility are powerful traits of lifelong learners.",
  "Clear pronunciation and steady pacing make any presentation far more impactful.",
];

const MAX_DURATION = 30; // seconds

type Phase = "ready" | "recording" | "evaluating" | "results";

const ReadAloud = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [sentenceIndex, setSentenceIndex] = useState(() =>
    Math.floor(Math.random() * SENTENCES.length),
  );
  const sentence = useMemo(() => SENTENCES[sentenceIndex], [sentenceIndex]);

  const [phase, setPhase] = useState<Phase>("ready");
  const [timeLeft, setTimeLeft] = useState(MAX_DURATION);
  const [elapsed, setElapsed] = useState(0);
  const [liveText, setLiveText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ReadAloudAnalysis | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const SpeechRecognition: any =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const transcriptRef = useRef("");
  const phaseRef = useRef<Phase>("ready");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* noop */ }
      }
    };
  }, []);

  const startRecording = () => {
    setErrorMsg(null);
    setLiveText("");
    transcriptRef.current = "";
    setTimeLeft(MAX_DURATION);
    setElapsed(0);

    if (!SpeechRecognition) {
      setErrorMsg("Speech recognition is not supported here. Please use Chrome or Edge.");
      return;
    }

    setPhase("recording");

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = "";
      let final = "";
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript + " ";
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      transcriptRef.current = final.trim();
      setLiveText((final + interim).trim());
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (e: any) => {
      console.warn("SpeechRecognition error:", e.error);
      if (e.error === "not-allowed") {
        setErrorMsg("Microphone access denied. Please allow microphone access and retry.");
        stopRecording();
      }
    };

    recognition.onend = () => {
      if (phaseRef.current === "recording") {
        try { recognition.start(); } catch { /* noop */ }
      }
    };

    recognitionRef.current = recognition;
    try { recognition.start(); } catch (err) {
      console.warn("Could not start recognition:", err);
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        setElapsed((e) => e + 1);
        if (next <= 0) {
          if (timerRef.current) clearInterval(timerRef.current);
          finishRecording(MAX_DURATION);
          return 0;
        }
        return next;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    finishRecording(elapsed || 1);
  };

  const finishRecording = async (durationSeconds: number) => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* noop */ }
    }
    setPhase("evaluating");
    // small delay so the last final result lands
    await new Promise((r) => setTimeout(r, 400));
    const finalTranscript = transcriptRef.current || liveText;
    await evaluate(finalTranscript, durationSeconds);
  };

  const evaluate = async (transcript: string, durationSeconds: number) => {
    try {
      const analysis = await evaluateReadAloudDirect(sentence, transcript);
      setResult(analysis);

      if (user) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase.from("sessions") as any).insert({
            user_id: user.id,
            type: "read_aloud",
            topic: sentence,
            content: analysis.transcript,
            score: analysis.score,
            feedback: { analysis },
            duration: durationSeconds,
          });

          const { data: progressData } = await supabase
            .from("user_progress")
            .select("*")
            .eq("user_id", user.id)
            .single();

          if (progressData) {
            const p = progressData as {
              sessions_completed: number;
              total_score: number;
              best_score: number;
              practice_hours: number;
              accuracy: number;
              clarity: number;
              fluency: number;
              pronunciation: number;
              professional_tone: number;
            };
            const ns = p.sessions_completed + 1;
            const sb = analysis.skillBreakdown;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("user_progress") as any)
              .update({
                sessions_completed: ns,
                total_score: p.total_score + analysis.score,
                best_score: Math.max(p.best_score, analysis.score),
                practice_hours: Number((p.practice_hours + durationSeconds / 3600).toFixed(3)),
                accuracy: (p.accuracy * (ns - 1) + sb.accuracy) / ns,
                clarity: (p.clarity * (ns - 1) + sb.clarity) / ns,
                fluency: (p.fluency * (ns - 1) + sb.fluency) / ns,
                pronunciation: (p.pronunciation * (ns - 1) + sb.pronunciation) / ns,
                professional_tone: (p.professional_tone * (ns - 1) + sb.professionalTone) / ns,
                updated_at: new Date().toISOString(),
              })
              .eq("user_id", user.id);

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("past_sessions") as any).insert({
              user_id: user.id,
              date: new Date().toISOString().split("T")[0],
              overall: analysis.score,
              accuracy: sb.accuracy,
              clarity: sb.clarity,
              fluency: sb.fluency,
              pronunciation: sb.pronunciation,
              professional_tone: sb.professionalTone,
            });
          }
        } catch (dbErr) {
          console.warn("DB save failed (non-critical):", dbErr);
        }
      }
    } catch (err) {
      console.error("Evaluation error:", err);
      setErrorMsg("Evaluation failed. Please try again.");
    }
    setPhase("results");
  };

  const reset = () => {
    setPhase("ready");
    setTimeLeft(MAX_DURATION);
    setElapsed(0);
    setLiveText("");
    setErrorMsg(null);
    setResult(null);
  };

  const nextSentence = () => {
    let idx = Math.floor(Math.random() * SENTENCES.length);
    if (idx === sentenceIndex) idx = (idx + 1) % SENTENCES.length;
    setSentenceIndex(idx);
    reset();
  };

  const playReference = () => {
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = "en-US";
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const progressPct = ((MAX_DURATION - timeLeft) / MAX_DURATION) * 100;
  const scoreColor = (s: number) =>
    s >= 80 ? "text-emerald-600" : s >= 60 ? "text-amber-500" : "text-red-500";

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate("/")} className="p-2">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold">Read Aloud</h1>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base text-muted-foreground font-medium flex items-center justify-between">
              <span>Read this sentence aloud</span>
              <Button size="sm" variant="ghost" onClick={playReference} title="Listen to reference">
                <Volume2 className="h-4 w-4 mr-1" /> Listen
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold leading-relaxed text-foreground">
              "{sentence}"
            </p>
            <p className="text-sm text-muted-foreground mt-3">
              You have up to {MAX_DURATION} seconds. Read clearly and at a natural pace.
            </p>
          </CardContent>
        </Card>

        <AnimatePresence mode="wait">
          {phase === "ready" && (
            <motion.div key="ready" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <Card>
                <CardContent className="py-12 flex flex-col items-center gap-6">
                  <div className="w-24 h-24 rounded-full bg-primary/10 border-4 border-primary/30 flex items-center justify-center">
                    <Mic className="h-10 w-10 text-primary" />
                  </div>
                  <div className="text-center space-y-2">
                    <p className="text-lg font-semibold">Ready to read?</p>
                    <p className="text-sm text-muted-foreground">
                      Tap Start, then read the sentence above clearly into your microphone.
                    </p>
                  </div>
                  {errorMsg && <p className="text-sm text-destructive text-center">{errorMsg}</p>}
                  <Button size="lg" className="px-10" onClick={startRecording}>
                    <Mic className="mr-2 h-5 w-5" /> Start Recording
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {phase === "recording" && (
            <motion.div key="recording" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <Card className="border-2 border-destructive/40">
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <motion.div className="w-3 h-3 rounded-full bg-destructive" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                      <span className="font-semibold text-destructive">Recording…</span>
                    </div>
                    <span className="text-2xl font-mono font-bold">
                      0:{timeLeft.toString().padStart(2, "0")}
                    </span>
                  </div>
                  <Progress value={progressPct} className="w-full mt-2" />
                </CardHeader>
                <CardContent className="py-8 flex flex-col items-center gap-6">
                  <div className="flex items-end gap-1 h-16">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 rounded-full bg-primary"
                        animate={{ height: ["8px", `${Math.random() * 48 + 8}px`, "8px"] }}
                        transition={{ duration: 0.4 + Math.random() * 0.3, repeat: Infinity, repeatType: "reverse", delay: i * 0.04 }}
                      />
                    ))}
                  </div>

                  <div className="w-full max-w-lg min-h-[4rem] p-4 rounded-xl bg-accent text-accent-foreground border text-center text-sm shadow-inner">
                    {liveText ? (
                      <p className="leading-relaxed font-medium">{liveText}</p>
                    ) : (
                      <p className="text-muted-foreground italic flex items-center justify-center gap-2">
                        <Mic className="h-4 w-4 animate-pulse opacity-50" /> Listening…
                      </p>
                    )}
                  </div>

                  <Button variant="destructive" size="lg" className="px-10" onClick={stopRecording}>
                    <Square className="mr-2 h-5 w-5 fill-current" /> Stop & Evaluate
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {phase === "evaluating" && (
            <motion.div key="evaluating" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Card>
                <CardContent className="py-16 flex flex-col items-center gap-6">
                  <motion.div className="w-20 h-20 rounded-full border-4 border-primary border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
                  <div className="text-center space-y-2">
                    <p className="text-lg font-semibold">Comparing your reading…</p>
                    <p className="text-sm text-muted-foreground">AI is checking word-by-word accuracy</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {phase === "results" && result && (
            <motion.div key="results" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              <Card>
                <CardContent className="py-8 text-center">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, delay: 0.1 }}
                    className="w-28 h-28 rounded-full border-4 border-primary flex items-center justify-center mx-auto mb-4">
                    <span className={`text-4xl font-bold ${scoreColor(result.score)}`}>{result.score}</span>
                  </motion.div>
                  <p className="text-sm text-muted-foreground">Overall reading score</p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    {result.isPerfect ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-sm font-medium">
                        <CheckCircle2 className="h-4 w-4" /> Perfect read!
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-sm font-medium">
                        <XCircle className="h-4 w-4" /> {result.wordAccuracy}% word accuracy
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-base">What you said</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed bg-muted rounded-lg p-3">
                    {result.transcript || <em className="text-muted-foreground">[No speech detected]</em>}
                  </p>
                </CardContent>
              </Card>

              {(result.missedWords.length > 0 || result.extraWords.length > 0) && (
                <div className="grid md:grid-cols-2 gap-4">
                  {result.missedWords.length > 0 && (
                    <Card>
                      <CardHeader><CardTitle className="text-sm text-destructive">Missed words</CardTitle></CardHeader>
                      <CardContent className="flex flex-wrap gap-2">
                        {result.missedWords.map((w, i) => (
                          <span key={i} className="px-2 py-1 rounded-md bg-destructive/10 text-destructive text-xs font-medium">
                            {w}
                          </span>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                  {result.extraWords.length > 0 && (
                    <Card>
                      <CardHeader><CardTitle className="text-sm text-amber-600">Extra words</CardTitle></CardHeader>
                      <CardContent className="flex flex-wrap gap-2">
                        {result.extraWords.map((w, i) => (
                          <span key={i} className="px-2 py-1 rounded-md bg-amber-50 text-amber-700 text-xs font-medium">
                            {w}
                          </span>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              <Card>
                <CardHeader><CardTitle className="text-base">Feedback</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm leading-relaxed">
                  <p>{result.detailed_feedback}</p>
                  {result.strengths.length > 0 && (
                    <div>
                      <p className="font-semibold text-emerald-600 mb-1">Strengths</p>
                      <ul className="list-disc pl-5 space-y-1">
                        {result.strengths.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                  {result.improvements.length > 0 && (
                    <div>
                      <p className="font-semibold text-amber-600 mb-1">Improvements</p>
                      <ul className="list-disc pl-5 space-y-1">
                        {result.improvements.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="flex justify-center gap-3">
                <Button variant="outline" onClick={reset}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Try same sentence
                </Button>
                <Button onClick={nextSentence}>Next sentence</Button>
                <Button variant="ghost" onClick={() => navigate("/")}>Back to dashboard</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ReadAloud;
