import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Play, Pause, SkipForward, CheckCircle2, Volume2,
  Mic, Square, FileText, BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { conversationLines, questions } from "@/lib/mockData";
import { evaluateConversationAnswer, QuestionEvaluation } from "@/lib/aiService";
import ScoreRadar from "@/components/ScoreRadar";
import { useNavigate } from "react-router-dom";

const MAX_ANSWER_SECONDS = 20;
const MAX_PLAYS = 3;

type Phase = "listening" | "question" | "evaluating" | "results";

interface QuestionResult { qIndex: number; evaluation: QuestionEvaluation; }

const questionLabels = ["Factual", "Inference", "Situational"];
const questionColors = [
  "text-blue-600 bg-blue-50",
  "text-amber-600 bg-amber-50",
  "text-emerald-600 bg-emerald-50",
];

const SPEAKER_COLORS: Record<string, string> = {
  Manager: "bg-blue-500", Priya: "bg-rose-400", Rohan: "bg-emerald-500",
};

// ── Voice selection (Web Speech API) ─────────────────────────────────────────
interface VoiceProfile { voice: SpeechSynthesisVoice | null; pitch: number; rate: number; }

function pickVoices(voices: SpeechSynthesisVoice[]): Record<string, VoiceProfile> {
  const en = voices.filter((v) => v.lang.startsWith("en"));
  const femaleKw = ["zira","female","samantha","victoria","karen","moira","fiona","tessa","serena","hazel","emma","ava","aria"];
  const maleKw   = ["david","mark","daniel","male","james","george","fred","alex","tom","matthew","ryan"];
  const femaleVoices = en.filter((v) => femaleKw.some((k) => v.name.toLowerCase().includes(k)));
  const maleVoices   = en.filter((v) => maleKw.some((k) => v.name.toLowerCase().includes(k)));
  const allMale   = maleVoices.length   ? maleVoices   : en.filter((v) => !femaleVoices.includes(v));
  const allFemale = femaleVoices.length ? femaleVoices : en;
  return {
    Manager: { voice: allMale[0]   ?? null, pitch: 0.92, rate: 1.0  },
    Priya:   { voice: allFemale[0] ?? null, pitch: 1.25, rate: 1.05 },
    Rohan:   { voice: allMale[1] ?? allMale[0] ?? null, pitch: 1.05, rate: 0.95 },
  };
}

// ── Score bar ────────────────────────────────────────────────────────────────
const ScoreBar = ({ label, value, delay }: { label: string; value: number; delay: number }) => (
  <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay }} className="space-y-1">
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}/100</span>
    </div>
    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
      <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${value}%` }}
        transition={{ delay: delay + 0.2, duration: 0.7, ease: "easeOut" }} />
    </div>
  </motion.div>
);

// ── Inline mic recorder with LIVE SpeechRecognition ─────────────────────────
// Records audio AND transcribes in real-time using browser's built-in speech engine.
// Passes the transcript text (not audio blob) to the parent.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

interface InlineMicProps { onDone: (transcript: string) => void; maxSeconds?: number; }

const InlineMic = ({ onDone, maxSeconds = MAX_ANSWER_SECONDS }: InlineMicProps) => {
  const [state, setState] = useState<"idle" | "recording" | "done">("idle");
  const [timeLeft, setTimeLeft] = useState(maxSeconds);
  const [liveText, setLiveText] = useState("");
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef("");

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recognitionRef.current) try { recognitionRef.current.stop(); } catch {}
  }, []);

  const start = () => {
    transcriptRef.current = "";
    setLiveText("");
    setState("recording");
    setTimeLeft(maxSeconds);

    // Start SpeechRecognition
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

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

      recognition.onerror = (e: any) => {
        console.warn("SpeechRecognition error:", e.error);
      };

      recognition.onend = () => {
        // If still recording, restart (browser sometimes stops early)
        if (state === "recording") {
          try { recognition.start(); } catch {}
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    }

    // Timer countdown
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stop();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setState("done");
    // Small delay so final recognition results arrive
    setTimeout(() => {
      const finalText = transcriptRef.current || liveText;
      console.log("[InlineMic] Final transcript:", finalText);
      onDone(finalText);
    }, 500);
  };

  const pct = ((maxSeconds - timeLeft) / maxSeconds) * 100;

  return (
    <div className="flex flex-col items-center gap-4">
      {state === "idle" && (
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
          <Button variant="hero" className="w-20 h-20 rounded-full" onClick={start}><Mic className="!w-7 !h-7" /></Button>
          <p className="text-xs text-muted-foreground mt-2">Tap to answer</p>
        </motion.div>
      )}
      {state === "recording" && (
        <motion.div className="flex flex-col items-center gap-3 w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Waveform */}
          <div className="flex items-end gap-0.5 h-10">
            {Array.from({ length: 20 }).map((_, i) => (
              <motion.div key={i} className="w-1.5 rounded-full bg-primary"
                animate={{ height: ["4px", `${Math.random() * 32 + 4}px`, "4px"] }}
                transition={{ duration: 0.35 + Math.random() * 0.3, repeat: Infinity, repeatType: "reverse", delay: i * 0.05 }} />
            ))}
          </div>

          {/* Live transcription preview */}
          {liveText && (
            <div className="w-full bg-muted/50 rounded-lg px-3 py-2 text-sm text-muted-foreground italic max-h-16 overflow-y-auto">
              "{liveText}"
            </div>
          )}

          <div className="w-full space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <motion.span className="inline-block w-2 h-2 rounded-full bg-destructive"
                  animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                Recording
              </span>
              <span className="font-mono font-semibold">{timeLeft}s left</span>
            </div>
            <Progress value={pct} className="h-1.5" />
          </div>
          <Button size="sm" variant="destructive" onClick={stop}>
            <Square className="mr-1 h-3 w-3 fill-current" /> Stop & Submit
          </Button>
        </motion.div>
      )}
      {state === "done" && (
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <p className="text-xs text-muted-foreground mt-1">Evaluating with AI…</p>
        </motion.div>
      )}
    </div>
  );
};

// ── Main Session page ────────────────────────────────────────────────────────
const Session = () => {
  const navigate = useNavigate();
  const [phase, setPhase]                     = useState<Phase>("listening");
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [isPlaying, setIsPlaying]             = useState(false);
  const [activeLine, setActiveLine]           = useState(-1);
  const [results, setResults]                 = useState<QuestionResult[]>([]);
  const [evaluatingIndex, setEvaluatingIndex] = useState<number | null>(null);
  const [playCount, setPlayCount]             = useState(0);

  const synthRef    = useRef(window.speechSynthesis);
  const voiceMapRef = useRef<Record<string, VoiceProfile>>({});
  const cancelRef   = useRef(false);

  useEffect(() => {
    const load = () => {
      const v = synthRef.current.getVoices();
      if (v.length) voiceMapRef.current = pickVoices(v);
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  useEffect(() => { setPlayCount(0); }, [currentQuestion]);

  const speakUtterance = useCallback((text: string, speaker: string, onEnd: () => void) => {
    synthRef.current.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const p = voiceMapRef.current[speaker];
    if (p?.voice) u.voice = p.voice;
    u.pitch = p?.pitch ?? 1;
    u.rate  = p?.rate  ?? 1;
    u.onend = onEnd;
    u.onerror = onEnd;
    synthRef.current.speak(u);
  }, []);

  const playConversation = useCallback(() => {
    cancelRef.current = false;
    setIsPlaying(true);
    setActiveLine(0);
    const playLine = (idx: number) => {
      if (cancelRef.current || idx >= conversationLines.length) {
        setIsPlaying(false);
        setActiveLine(-1);
        if (!cancelRef.current) setPhase("question");
        return;
      }
      setActiveLine(idx);
      speakUtterance(conversationLines[idx].text, conversationLines[idx].speaker, () => {
        setTimeout(() => playLine(idx + 1), 300);
      });
    };
    playLine(0);
  }, [speakUtterance]);

  const stopPlaying = useCallback(() => {
    cancelRef.current = true;
    synthRef.current.cancel();
    setIsPlaying(false);
    setActiveLine(-1);
  }, []);

  const playQuestion = useCallback(() => {
    if (playCount >= MAX_PLAYS) return;
    setPlayCount((c) => c + 1);
    synthRef.current.cancel();
    const u = new SpeechSynthesisUtterance(questions[currentQuestion].text);
    const p = voiceMapRef.current["Manager"];
    if (p?.voice) u.voice = p.voice;
    u.pitch = 1.0; u.rate = 1.0;
    u.onend = () => setIsPlaying(false);
    setIsPlaying(true);
    synthRef.current.speak(u);
  }, [currentQuestion, playCount]);

  // Now receives transcript TEXT from InlineMic (not an audio blob)
  const handleTranscript = useCallback(async (transcript: string) => {
    setEvaluatingIndex(currentQuestion);
    setPhase("evaluating");
    const q = questions[currentQuestion];
    const evaluation = await evaluateConversationAnswer(q.text, q.expectedAnswer, q.type, transcript);
    setResults((prev) => [...prev, { qIndex: currentQuestion, evaluation }]);
    setEvaluatingIndex(null);
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion((c) => c + 1);
      setPhase("question");
    } else {
      setPhase("results");
    }
  }, [currentQuestion]);

  const finalScores = results.length > 0 ? {
    accuracy:         Math.round(results.reduce((s, r) => s + r.evaluation.accuracy,        0) / results.length),
    clarity:          Math.round(results.reduce((s, r) => s + r.evaluation.clarity,         0) / results.length),
    fluency:          Math.round(results.reduce((s, r) => s + r.evaluation.fluency,         0) / results.length),
    pronunciation:    Math.round(results.reduce((s, r) => s + r.evaluation.fluency * 0.9,   0) / results.length),
    professionalTone: Math.round(results.reduce((s, r) => s + r.evaluation.relevance,       0) / results.length),
  } : { accuracy: 0, clarity: 0, fluency: 0, pronunciation: 0, professionalTone: 0 };

  const overallScore = results.length > 0
    ? Math.round(results.reduce((s, r) => s + r.evaluation.overallScore, 0) / results.length)
    : 0;

  const scoreColor = (s: number) =>
    s >= 80 ? "text-emerald-600" : s >= 60 ? "text-amber-500" : "text-red-500";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-20">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => { stopPlaying(); navigate("/"); }}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          <div className="flex items-center gap-2">
            {["listening", "question", "results"].map((p, i) => (
              <div key={p} className={`w-2.5 h-2.5 rounded-full transition-colors ${
                (phase === "listening" && i === 0) || (phase === "question" && i <= 1) ||
                (phase === "evaluating" && i <= 1) || (phase === "results" && i <= 2)
                  ? "bg-primary" : "bg-muted"
              }`} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">Workplace Discussion</p>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <AnimatePresence mode="wait">

          {/* ── LISTENING ───────────────────────────────────────── */}
          {phase === "listening" && (
            <motion.div key="listening" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-accent flex items-center justify-center mx-auto">
                  <Volume2 className="w-7 h-7 text-primary" />
                </div>
                <h2 className="text-2xl font-bold">Listen to the Conversation</h2>
                <p className="text-muted-foreground">3 speakers · ~35 seconds</p>
              </div>

              {/* Current speaker pill */}
              <div className="flex justify-center min-h-[36px] items-center">
                <AnimatePresence mode="wait">
                  {activeLine >= 0 && (() => {
                    const line = conversationLines[activeLine];
                    const color = SPEAKER_COLORS[line.speaker] ?? "bg-gray-400";
                    return (
                      <motion.div key={activeLine}
                        initial={{ opacity: 0, scale: 0.85, y: 4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.2 }}
                        className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-muted border border-border"
                      >
                        <div className={`w-6 h-6 rounded-full ${color} text-white flex items-center justify-center text-[10px] font-bold`}>
                          {line.avatar}
                        </div>
                        <span className="text-sm font-semibold">{line.speaker}</span>
                        {line.gender === "female" && <span className="text-[10px] text-rose-400 font-medium">♀</span>}
                        <div className="flex gap-0.5 ml-1">
                          {[0, 1, 2].map((i) => (
                            <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-primary"
                              animate={{ opacity: [0.3, 1, 0.3] }}
                              transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.2 }} />
                          ))}
                        </div>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>

              {/* Waveform */}
              <Card>
                <CardContent className="p-8 flex flex-col items-center gap-6">
                  <div className="w-full h-14 bg-muted rounded-xl flex items-center justify-center gap-0.5 overflow-hidden">
                    {Array.from({ length: 40 }).map((_, i) => (
                      <motion.div key={i} className="w-1 rounded-full bg-primary/40"
                        animate={isPlaying ? { height: [4, Math.random() * 24 + 4, 4] } : { height: 4 }}
                        transition={isPlaying ? { duration: 0.4 + Math.random() * 0.4, repeat: Infinity, repeatType: "reverse", delay: i * 0.03 } : {}}
                      />
                    ))}
                  </div>
                  <div className="flex gap-3">
                    {!isPlaying ? (
                      <Button variant="hero" onClick={playConversation}>
                        <Play className="mr-2 h-4 w-4 fill-current" /> Play Conversation
                      </Button>
                    ) : (
                      <Button variant="hero" onClick={stopPlaying}>
                        <Pause className="mr-2 h-4 w-4 fill-current" /> Stop
                      </Button>
                    )}
                    <Button variant="hero-outline" onClick={() => { stopPlaying(); setPhase("question"); }}>
                      Skip <SkipForward className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
              <p className="text-center text-sm text-muted-foreground">
                Listen carefully — you'll answer 3 questions (20 seconds each)
              </p>
            </motion.div>
          )}

          {/* ── QUESTION ────────────────────────────────────────── */}
          {phase === "question" && (
            <motion.div key={`question-${currentQuestion}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
              <div className="text-center">
                <div className="flex items-center justify-center gap-2">
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full ${questionColors[currentQuestion]}`}>
                    {questionLabels[currentQuestion]}
                  </span>
                  <span className="text-sm text-muted-foreground">Question {currentQuestion + 1} of {questions.length}</span>
                </div>
              </div>

              <Card>
                <CardContent className="p-6 flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center">
                    <Volume2 className="w-8 h-8 text-primary" />
                  </div>
                  <p className="text-sm text-muted-foreground text-center">
                    Press Play to hear the question, then record your answer below.
                  </p>
                  <div className="flex flex-col items-center gap-2">
                    <Button variant="hero" onClick={playQuestion} disabled={isPlaying || playCount >= MAX_PLAYS}>
                      <Play className="mr-2 h-4 w-4 fill-current" />
                      {isPlaying ? "Playing…" : playCount === 0 ? "Play Question" : "Replay Question"}
                    </Button>
                    <div className="flex gap-1 mt-1">
                      {Array.from({ length: MAX_PLAYS }).map((_, i) => (
                        <div key={i} className={`w-2 h-2 rounded-full transition-colors ${i < playCount ? "bg-primary" : "bg-muted"}`} />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {playCount >= MAX_PLAYS ? "Max plays reached" : `${playCount}/${MAX_PLAYS} plays used`}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
                    <Mic className="h-4 w-4" /> Your Answer
                    <span className="ml-auto text-xs">Max {MAX_ANSWER_SECONDS}s</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="py-6">
                  <InlineMic onDone={handleTranscript} maxSeconds={MAX_ANSWER_SECONDS} />
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ── EVALUATING ──────────────────────────────────────── */}
          {phase === "evaluating" && (
            <motion.div key="evaluating" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Card>
                <CardContent className="py-20 flex flex-col items-center gap-6">
                  <motion.div className="w-16 h-16 rounded-full border-4 border-primary border-t-transparent"
                    animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
                  <div className="text-center space-y-1">
                    <p className="font-semibold">Evaluating your answer with AI…</p>
                    <p className="text-sm text-muted-foreground">Gemini is scoring your response</p>
                  </div>
                  {evaluatingIndex !== null && (
                    <div className="flex gap-2">
                      {["Analyzing content", "Scoring accuracy", "Generating feedback"].map((s, i) => (
                        <motion.span key={s} className="text-xs px-2 py-1 bg-muted rounded-full text-muted-foreground"
                          animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.5 }}>
                          {s}
                        </motion.span>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ── RESULTS ─────────────────────────────────────────── */}
          {phase === "results" && results.length > 0 && (
            <motion.div key="results" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                </div>
                <h2 className="text-2xl font-bold">Session Complete!</h2>
                <p className="text-muted-foreground">Here's your AI-evaluated performance</p>
              </div>

              <Card>
                <CardContent className="p-8 text-center">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, delay: 0.1 }}
                    className="w-28 h-28 rounded-full border-4 border-primary flex items-center justify-center mx-auto mb-3">
                    <span className={`text-4xl font-bold ${scoreColor(overallScore)}`}>{overallScore}</span>
                  </motion.div>
                  <p className="font-semibold text-lg">{overallScore >= 80 ? "Excellent!" : overallScore >= 60 ? "Good effort!" : "Keep practising!"}</p>
                  <p className="text-sm text-muted-foreground">Average across {questions.length} questions</p>
                </CardContent>
              </Card>

              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground font-medium">Skill Radar</CardTitle></CardHeader>
                  <CardContent><ScoreRadar scores={finalScores} /></CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-muted-foreground font-medium flex items-center gap-2">
                      <BarChart3 className="h-4 w-4" /> Detailed Scores
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <ScoreBar label="Accuracy"  value={finalScores.accuracy}         delay={0}    />
                    <ScoreBar label="Clarity"   value={finalScores.clarity}          delay={0.05} />
                    <ScoreBar label="Fluency"   value={finalScores.fluency}          delay={0.1}  />
                    <ScoreBar label="Relevance" value={finalScores.professionalTone} delay={0.15} />
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" /> Question-by-Question Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  {results.map(({ qIndex, evaluation }) => (
                    <motion.div key={qIndex} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: qIndex * 0.15 }} className="border border-border rounded-xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${questionColors[qIndex]}`}>
                            Q{qIndex + 1} · {questionLabels[qIndex]}
                          </span>
                          <p className="text-sm font-medium text-foreground mt-1">{questions[qIndex].text}</p>
                        </div>
                        <span className={`text-2xl font-bold shrink-0 ${scoreColor(evaluation.overallScore)}`}>{evaluation.overallScore}</span>
                      </div>
                      {evaluation.transcript && evaluation.transcript !== "[No speech detected]" && evaluation.transcript !== "[Transcription failed]" && (
                        <div className="bg-muted/50 rounded-lg p-3">
                          <p className="text-xs text-muted-foreground mb-1 font-medium">You said:</p>
                          <p className="text-sm italic">"{evaluation.transcript}"</p>
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-2">
                        {[{ label: "Accuracy", val: evaluation.accuracy }, { label: "Fluency", val: evaluation.fluency }, { label: "Clarity", val: evaluation.clarity }].map(({ label, val }) => (
                          <div key={label} className="text-center bg-muted/30 rounded-lg py-2">
                            <div className={`text-lg font-bold ${scoreColor(val)}`}>{val}</div>
                            <div className="text-xs text-muted-foreground">{label}</div>
                          </div>
                        ))}
                      </div>
                      <p className="text-sm text-muted-foreground">{evaluation.feedback}</p>
                      {evaluation.keyPointsCovered.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-emerald-600 mb-1">✓ Points covered</p>
                          <ul className="text-xs space-y-0.5">{evaluation.keyPointsCovered.map((pt, i) => <li key={i} className="text-muted-foreground">• {pt}</li>)}</ul>
                        </div>
                      )}
                      {evaluation.keyPointsMissed.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-amber-600 mb-1">→ Could have mentioned</p>
                          <ul className="text-xs space-y-0.5">{evaluation.keyPointsMissed.map((pt, i) => <li key={i} className="text-muted-foreground">• {pt}</li>)}</ul>
                        </div>
                      )}
                    </motion.div>
                  ))}
                </CardContent>
              </Card>

              <div className="flex justify-center gap-3 pb-8">
                <Button variant="hero-outline" onClick={() => navigate("/")}>Back to Dashboard</Button>
                <Button variant="hero" onClick={() => { setPhase("listening"); setCurrentQuestion(0); setResults([]); stopPlaying(); setActiveLine(-1); }}>
                  Retry Session
                </Button>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
};

export default Session;
