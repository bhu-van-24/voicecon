import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Mic, Square, CheckCircle2, RefreshCw, FileText, BarChart3 } from "lucide-react";
import { evaluateJAMDirect, AIService, VoiceAnalysis } from "@/lib/aiService";

const jamTopics = [
  "The benefits of learning a second language",
  "How technology has changed communication",
  "The importance of environmental conservation",
  "Challenges of remote work",
  "The impact of social media on society",
  "Benefits of regular exercise",
  "The future of artificial intelligence",
  "Importance of mental health awareness",
  "Effects of climate change",
  "Value of lifelong learning",
];

type Phase = "ready" | "recording" | "evaluating" | "results";

interface EvaluationResult extends VoiceAnalysis {
  transcript: string;
}

const ScoreBar = ({ label, value, delay }: { label: string; value: number; delay: number }) => (
  <motion.div
    initial={{ opacity: 0, x: -20 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ delay }}
    className="space-y-1"
  >
    <div className="flex justify-between text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <span className="font-bold text-primary">{value}/100</span>
    </div>
    <div className="h-2 bg-muted rounded-full overflow-hidden">
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary"
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ delay: delay + 0.2, duration: 0.8, ease: "easeOut" }}
      />
    </div>
  </motion.div>
);

const JustAMinute = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [topic] = useState(() => jamTopics[Math.floor(Math.random() * jamTopics.length)]);
  const [phase, setPhase] = useState<Phase>("ready");
  const [timeLeft, setTimeLeft] = useState(60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveText, setLiveText] = useState("");

  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  // Recording refs
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const transcriptRef = useRef<string>("");

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
    };
  }, []);

  const startRecording = async () => {
    setErrorMsg(null);
    setLiveText("");
    transcriptRef.current = "";
    setPhase("recording");
    setTimeLeft(60);
    setElapsedSeconds(0);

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
        if (e.error === 'not-allowed') {
          setErrorMsg("Microphone access denied. Please allow microphone access and try again.");
          stopRecording();
        }
      };

      recognition.onend = () => {
        if (phase === "recording") {
          try { recognition.start(); } catch {}
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (err) {
        console.warn("Could not start recognition:", err);
      }
    } else {
      setErrorMsg("Speech recognition is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    // Countdown timer
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        setElapsedSeconds((e) => e + 1);
        if (next <= 0) {
          if (timerRef.current) clearInterval(timerRef.current);
          handleStopAndEvaluate(60); // Full duration
          return 0;
        }
        return next;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    handleStopAndEvaluate(elapsedSeconds);
  };

  const handleStopAndEvaluate = async (duration: number) => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setPhase("evaluating");
    
    // Fallback if transcriptRef is empty but liveText has interim results
    const finalTranscript = transcriptRef.current || liveText;
    await evaluateRecording(finalTranscript, duration);
  };

  const evaluateRecording = async (transcriptText: string, duration: number) => {
    try {
      const analysis = await evaluateJAMDirect(topic, transcriptText, duration);
      setResult(analysis as EvaluationResult);

      // Save to Supabase if logged in
      if (user) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data: sessionData } = await (supabase.from("sessions") as any)
            .insert({
              user_id: user.id,
              type: "just_a_minute",
              topic,
              content: analysis.transcript,
              score: analysis.score,
              feedback: { analysis },
              duration,
            })
            .select()
            .single();

          if (sessionData) setSessionId(sessionData.id);

          // Update user progress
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
              fluency: number;
              clarity: number;
              pronunciation: number;
            };
            const ns = p.sessions_completed + 1;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("user_progress") as any)
              .update({
                sessions_completed: ns,
                total_score: p.total_score + analysis.score,
                best_score: Math.max(p.best_score, analysis.score),
                practice_hours: Number((p.practice_hours + duration / 3600).toFixed(3)),
                fluency: (p.fluency * (ns - 1) + analysis.skillBreakdown.fluency) / ns,
                clarity: (p.clarity * (ns - 1) + analysis.skillBreakdown.clarity) / ns,
                pronunciation: (p.pronunciation * (ns - 1) + analysis.skillBreakdown.pronunciation) / ns,
                updated_at: new Date().toISOString(),
              })
              .eq("user_id", user.id);

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase.from("past_sessions") as any).insert({
              user_id: user.id,
              date: new Date().toISOString().split("T")[0],
              overall: analysis.score,
              accuracy: analysis.skillBreakdown.accuracy,
              clarity: analysis.skillBreakdown.clarity,
              fluency: analysis.skillBreakdown.fluency,
              pronunciation: analysis.skillBreakdown.pronunciation,
              professional_tone: analysis.skillBreakdown.professionalTone,
            });
          }
        } catch (dbErr) {
          console.warn("DB save failed (non-critical):", dbErr);
        }
      }
    } catch (err) {
      console.error("Evaluation error:", err);
      setResult({ 
        score: 0, 
        strengths: [], 
        improvements: ["Evaluation failed."], 
        detailed_feedback: "Error capturing evaluation.", 
        transcript: "[Evaluation failed]", 
        skillBreakdown: { accuracy:0, clarity:0, fluency:0, pronunciation:0, professionalTone:0 }
      });
    }
    setPhase("results");
  };

  const reset = () => {
    setPhase("ready");
    setTimeLeft(60);
    setElapsedSeconds(0);
    setResult(null);
    setSessionId(null);
    setErrorMsg(null);
    setLiveText("");
  };

  const progressPct = ((60 - timeLeft) / 60) * 100;

  const scoreColor = (s: number) =>
    s >= 80 ? "text-emerald-600" : s >= 60 ? "text-amber-500" : "text-red-500";

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate("/")} className="p-2">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <Mic className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold">Just a Minute</h1>
          </div>
        </div>

        {/* Topic Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-muted-foreground font-medium">Your Topic</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold leading-relaxed text-foreground">{topic}</p>
            <p className="text-sm text-muted-foreground mt-2">
              Speak continuously for 60 seconds. You will be evaluated on fluency, clarity, pronunciation, and relevance.
            </p>
          </CardContent>
        </Card>

        <AnimatePresence mode="wait">
          {/* ── READY ── */}
          {phase === "ready" && (
            <motion.div
              key="ready"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <Card>
                <CardContent className="py-12 flex flex-col items-center gap-6">
                  <div className="w-24 h-24 rounded-full bg-primary/10 border-4 border-primary/30 flex items-center justify-center">
                    <Mic className="h-10 w-10 text-primary" />
                  </div>
                  <div className="text-center space-y-2">
                    <p className="text-lg font-semibold">Ready to record?</p>
                    <p className="text-sm text-muted-foreground">
                      Click Start — speak clearly for up to 60 seconds, then stop or let it auto-stop.
                    </p>
                  </div>
                  {errorMsg && (
                    <p className="text-sm text-destructive text-center">{errorMsg}</p>
                  )}
                  <Button size="lg" className="px-10" onClick={startRecording}>
                    <Mic className="mr-2 h-5 w-5" />
                    Start Recording
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ── RECORDING ── */}
          {phase === "recording" && (
            <motion.div
              key="recording"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <Card className="border-2 border-destructive/40">
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <motion.div
                        className="w-3 h-3 rounded-full bg-destructive"
                        animate={{ opacity: [1, 0.2, 1] }}
                        transition={{ duration: 1, repeat: Infinity }}
                      />
                      <span className="font-semibold text-destructive">Recording…</span>
                    </div>
                    <span className="text-2xl font-mono font-bold">
                      {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
                    </span>
                  </div>
                  <Progress value={progressPct} className="w-full mt-2" />
                </CardHeader>
                <CardContent className="py-8 flex flex-col items-center gap-6">
                  {/* Animated waveform bars */}
                  <div className="flex items-end gap-1 h-16">
                    {Array.from({ length: 28 }).map((_, i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 rounded-full bg-primary"
                        animate={{ height: ["8px", `${Math.random() * 48 + 8}px`, "8px"] }}
                        transition={{
                          duration: 0.4 + Math.random() * 0.3,
                          repeat: Infinity,
                          repeatType: "reverse",
                          delay: i * 0.04,
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-sm text-muted-foreground">Speak clearly about: <strong>{topic}</strong></p>
                  
                  {/* Live transcript feedback */}
                  <div className="w-full max-w-lg min-h-[4rem] p-4 rounded-xl bg-accent text-accent-foreground border text-center text-sm shadow-inner overflow-hidden">
                    {liveText ? (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="leading-relaxed font-medium"
                      >
                        {liveText}
                      </motion.p>
                    ) : (
                      <p className="text-muted-foreground italic flex items-center justify-center h-full gap-2">
                        <Mic className="h-4 w-4 animate-pulse opacity-50" />
                        Listening for speech...
                      </p>
                    )}
                  </div>

                  <Button variant="destructive" size="lg" className="px-10 mt-2" onClick={stopRecording}>
                    <Square className="mr-2 h-5 w-5 fill-current" />
                    Stop & Evaluate
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ── EVALUATING ── */}
          {phase === "evaluating" && (
            <motion.div
              key="evaluating"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
            >
              <Card>
                <CardContent className="py-16 flex flex-col items-center gap-6">
                  <motion.div
                    className="w-20 h-20 rounded-full border-4 border-primary border-t-transparent"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  />
                  <div className="text-center space-y-2">
                    <p className="text-lg font-semibold">Analyzing your speech…</p>
                    <p className="text-sm text-muted-foreground">
                      Gemini AI is transcribing and evaluating your recording
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs text-muted-foreground">
                    {["Transcribing audio", "Evaluating fluency", "Scoring pronunciation"].map((step, i) => (
                      <motion.span
                        key={step}
                        className="px-2 py-1 bg-muted rounded-full"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.5 }}
                      >
                        {step}
                      </motion.span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ── RESULTS ── */}
          {phase === "results" && result && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* Overall Score */}
              <Card>
                <CardContent className="py-8 text-center">
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, delay: 0.1 }}
                    className="w-28 h-28 rounded-full border-4 border-primary flex items-center justify-center mx-auto mb-4"
                  >
                    <span className={`text-4xl font-bold ${scoreColor(result.score)}`}>
                      {result.score}
                    </span>
                  </motion.div>
                  <p className="text-xl font-bold text-foreground">
                    {result.score >= 80 ? "Excellent! 🎉" : result.score >= 60 ? "Good effort! 👍" : "Keep practising! 💪"}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">{result.detailed_feedback}</p>
                </CardContent>
              </Card>

              {/* Transcript */}
              {result.transcript && result.transcript !== "[Transcription unavailable]" && result.transcript !== "[Could not transcribe audio]" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileText className="h-4 w-4 text-primary" />
                      Your Speech (Transcript)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted-foreground italic">
                      "{result.transcript}"
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Skill Breakdown */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Skill Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ScoreBar label="Fluency" value={result.skillBreakdown.fluency} delay={0} />
                  <ScoreBar label="Clarity" value={result.skillBreakdown.clarity} delay={0.05} />
                  <ScoreBar label="Pronunciation" value={result.skillBreakdown.pronunciation} delay={0.1} />
                  <ScoreBar label="Accuracy" value={result.skillBreakdown.accuracy} delay={0.15} />
                  <ScoreBar label="Professional Tone" value={result.skillBreakdown.professionalTone} delay={0.2} />
                </CardContent>
              </Card>

              {/* Strengths & Improvements */}
              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm text-emerald-600 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" /> Strengths
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {result.strengths.map((s, i) => (
                        <motion.li
                          key={i}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.3 + i * 0.1 }}
                          className="text-sm flex gap-2"
                        >
                          <span className="text-emerald-500 mt-0.5">✓</span>
                          <span>{s}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm text-amber-600 flex items-center gap-2">
                      <RefreshCw className="h-4 w-4" /> Areas to Improve
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {result.improvements.map((imp, i) => (
                        <motion.li
                          key={i}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.3 + i * 0.1 }}
                          className="text-sm flex gap-2"
                        >
                          <span className="text-amber-500 mt-0.5">→</span>
                          <span>{imp}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </div>

              {/* Actions */}
              <div className="flex justify-center gap-4 pb-8">
                <Button variant="outline" onClick={() => navigate("/")}>
                  Back to Dashboard
                </Button>
                <Button onClick={reset}>
                  <Mic className="mr-2 h-4 w-4" /> Try Another Topic
                </Button>
                {sessionId && (
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/review?sessionId=${sessionId}`)}
                  >
                    View Full Review
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default JustAMinute;