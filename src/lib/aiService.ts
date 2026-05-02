// AI evaluation service — routes all calls to the `evaluate` edge function
// which uses Lovable AI Gateway under the hood. No direct LLM calls from the client.

import { supabase } from "@/integrations/supabase/client";

// ─── Helpers ─────────────────────────────────────────────────────────────
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function callEvaluate<T>(payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("evaluate", {
    body: payload,
  });
  if (error) {
    console.error("[evaluate] invoke error:", error);
    throw new Error(error.message || "Evaluation request failed");
  }
  if (!data) throw new Error("Empty response from evaluator");
  if ((data as { error?: string }).error) {
    throw new Error((data as { error: string }).error);
  }
  return (data as { data: T }).data;
}

// ─── Types ────────────────────────────────────────────────────────────────
export interface EssayAnalysis {
  score: number;
  strengths: string[];
  improvements: string[];
  detailed_feedback: string;
  skillBreakdown: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

export interface VoiceAnalysis {
  score: number;
  strengths: string[];
  improvements: string[];
  detailed_feedback: string;
  transcript?: string;
  skillBreakdown: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

export interface QuestionEvaluation {
  transcript: string;
  accuracy: number;
  fluency: number;
  clarity: number;
  relevance: number;
  overallScore: number;
  feedback: string;
  keyPointsMissed: string[];
  keyPointsCovered: string[];
}

export interface ComprehensiveReview {
  overallAssessment: string;
  strengths: string[];
  areasForImprovement: string[];
  specificTips: string[];
  skillBreakdown: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
  nextSteps: string[];
  recommendedPractice: string[];
}

export interface ComprehensiveUserAnalysis {
  skillDevelopment: {
    accuracy: { current: number; trend: "up" | "down" | "stable" };
    clarity: { current: number; trend: "up" | "down" | "stable" };
    fluency: { current: number; trend: "up" | "down" | "stable" };
    pronunciation: { current: number; trend: "up" | "down" | "stable" };
    professionalTone: { current: number; trend: "up" | "down" | "stable" };
  };
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  nextMilestones: string[];
  personalizedTips: string[];
}

interface SessionFeedback {
  skillBreakdown?: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

const ZERO_BREAKDOWN = {
  accuracy: 0,
  clarity: 0,
  fluency: 0,
  pronunciation: 0,
  professionalTone: 0,
};

// ─── Public API ──────────────────────────────────────────────────────────
export async function evaluateEssayDirect(
  topic: string,
  essayContent: string,
): Promise<EssayAnalysis> {
  try {
    const result = await callEvaluate<EssayAnalysis>({
      task: "essay",
      topic,
      essay: essayContent,
    });
    return normalizeEssay(result);
  } catch (err) {
    console.error("Essay evaluation failed:", err);
    return {
      score: 0,
      strengths: [],
      improvements: [
        err instanceof Error ? err.message : "Could not complete evaluation.",
      ],
      detailed_feedback: "The evaluation service is currently unavailable.",
      skillBreakdown: { ...ZERO_BREAKDOWN },
    };
  }
}

export async function evaluateJAMDirect(
  topic: string,
  transcript: string,
  durationSeconds: number,
): Promise<VoiceAnalysis> {
  try {
    const result = await callEvaluate<VoiceAnalysis>({
      task: "jam",
      topic,
      transcript,
      durationSeconds,
    });
    return { ...normalizeVoice(result), transcript };
  } catch (err) {
    console.error("JAM evaluation failed:", err);
    return {
      score: 0,
      strengths: [],
      improvements: [err instanceof Error ? err.message : "Failed to evaluate."],
      detailed_feedback: "Evaluation failed.",
      transcript,
      skillBreakdown: { ...ZERO_BREAKDOWN },
    };
  }
}

export async function analyzeVoiceRecordingDirect(
  topic: string,
  audioBlob: Blob,
  durationSeconds: number,
): Promise<VoiceAnalysis & { transcript: string }> {
  const base64Audio = await blobToBase64(audioBlob);
  const mimeType = (audioBlob.type.split(";")[0] || "audio/webm") as string;

  const result = await callEvaluate<VoiceAnalysis & { transcript: string }>({
    task: "voice",
    topic,
    audioBase64: base64Audio,
    mimeType,
    durationSeconds,
  });

  const normalized = normalizeVoice(result);
  return {
    ...normalized,
    transcript: result.transcript || "",
  };
}

export interface ReadAloudAnalysis {
  score: number;
  wordAccuracy: number;
  missedWords: string[];
  extraWords: string[];
  isPerfect: boolean;
  strengths: string[];
  improvements: string[];
  detailed_feedback: string;
  transcript: string;
  skillBreakdown: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

export async function evaluateReadAloudDirect(
  sentence: string,
  transcript: string,
): Promise<ReadAloudAnalysis> {
  try {
    const result = await callEvaluate<Partial<ReadAloudAnalysis>>({
      task: "read_aloud",
      sentence,
      transcript,
    });
    return {
      score: clamp(result.score),
      wordAccuracy: clamp(result.wordAccuracy),
      missedWords: Array.isArray(result.missedWords) ? result.missedWords : [],
      extraWords: Array.isArray(result.extraWords) ? result.extraWords : [],
      isPerfect: Boolean(result.isPerfect),
      strengths: Array.isArray(result.strengths) ? result.strengths : [],
      improvements: Array.isArray(result.improvements) ? result.improvements : [],
      detailed_feedback: result.detailed_feedback || "",
      transcript,
      skillBreakdown: normalizeBreakdown(result.skillBreakdown),
    };
  } catch (err) {
    console.error("Read-aloud evaluation failed:", err);
    return {
      score: 0,
      wordAccuracy: 0,
      missedWords: [],
      extraWords: [],
      isPerfect: false,
      strengths: [],
      improvements: [err instanceof Error ? err.message : "Failed to evaluate."],
      detailed_feedback: "Evaluation failed.",
      transcript,
      skillBreakdown: { ...ZERO_BREAKDOWN },
    };
  }
}

export async function evaluateConversationAnswer(
  questionText: string,
  expectedAnswer: string,
  questionType: "factual" | "inference" | "situational",
  transcript: string,
): Promise<QuestionEvaluation> {
  try {
    const result = await callEvaluate<Omit<QuestionEvaluation, "transcript">>({
      task: "conversation",
      questionText,
      expectedAnswer,
      questionType,
      transcript,
    });
    return {
      transcript: transcript || "[No speech detected]",
      accuracy: clamp(result.accuracy),
      fluency: clamp(result.fluency),
      clarity: clamp(result.clarity),
      relevance: clamp(result.relevance),
      overallScore: clamp(result.overallScore),
      feedback: result.feedback || "No feedback generated.",
      keyPointsCovered: Array.isArray(result.keyPointsCovered)
        ? result.keyPointsCovered
        : [],
      keyPointsMissed: Array.isArray(result.keyPointsMissed)
        ? result.keyPointsMissed
        : [],
    };
  } catch (err) {
    console.error("[evaluateConversationAnswer] failed:", err);
    return {
      transcript: transcript || "[Transcription failed]",
      accuracy: 0,
      fluency: 0,
      clarity: 0,
      relevance: 0,
      overallScore: 0,
      feedback:
        err instanceof Error
          ? err.message
          : "Evaluation could not be completed. Please try again.",
      keyPointsCovered: [],
      keyPointsMissed: [],
    };
  }
}

// ─── Backwards-compat wrapper class ──────────────────────────────────────
export class AIService {
  static analyzeEssay(topic: string, essay: string) {
    return evaluateEssayDirect(topic, essay);
  }

  static analyzeVoiceRecording(
    topic: string,
    transcript: string,
    duration: number,
  ) {
    return evaluateJAMDirect(topic, transcript, duration);
  }

  static async generateComprehensiveReview(
    sessionType: "essay" | "just_a_minute" | "conversation",
    topic: string,
    content: string,
    score: number,
    _basicFeedback?: unknown,
  ): Promise<ComprehensiveReview> {
    try {
      const result = await callEvaluate<ComprehensiveReview>({
        task: "review",
        sessionType,
        topic,
        content: content.slice(0, 4000),
        score,
      });
      return {
        overallAssessment: result.overallAssessment || "",
        strengths: result.strengths || [],
        areasForImprovement: result.areasForImprovement || [],
        specificTips: result.specificTips || [],
        skillBreakdown: { ...ZERO_BREAKDOWN, ...(result.skillBreakdown || {}) },
        nextSteps: result.nextSteps || [],
        recommendedPractice: result.recommendedPractice || [],
      };
    } catch (err) {
      console.error("Comprehensive review failed:", err);
      return AIService.getMockComprehensiveReview(sessionType, score);
    }
  }

  static getMockComprehensiveReview(
    sessionType: string,
    score: number,
  ): ComprehensiveReview {
    return {
      overallAssessment: `Your ${sessionType.replace(
        "_",
        " ",
      )} session shows ${score >= 70 ? "solid" : "developing"} performance.`,
      strengths: ["Showed effort", "Engaged with the topic"],
      areasForImprovement: ["Refine delivery", "Improve structure"],
      specificTips: [
        "Practice daily for 10 minutes",
        "Record and review your sessions",
      ],
      skillBreakdown: { ...ZERO_BREAKDOWN },
      nextSteps: ["Complete more practice sessions"],
      recommendedPractice: ["Read aloud daily"],
    };
  }

  static async generateComprehensiveUserAnalysis(
    sessions: any[],
  ): Promise<ComprehensiveUserAnalysis> {
    // Local computation — no AI call needed.
    const avg = (key: string) => {
      let total = 0;
      let count = 0;
      for (const s of sessions) {
        let val = undefined;
        if (s.feedback?.analysis?.skillBreakdown?.[key] !== undefined) {
          val = s.feedback.analysis.skillBreakdown[key];
        } else if (s.feedback?.skillBreakdown?.[key] !== undefined) {
          val = s.feedback.skillBreakdown[key];
        }
        
        if (typeof val === 'number' && !isNaN(val)) {
          total += val;
          count++;
        }
      }
      return count > 0 ? Math.round(total / count) : 0;
    };

    const trend = (): "up" | "down" | "stable" => "stable";

    return {
      skillDevelopment: {
        accuracy: { current: avg("accuracy"), trend: trend() },
        clarity: { current: avg("clarity"), trend: trend() },
        fluency: { current: avg("fluency"), trend: trend() },
        pronunciation: { current: avg("pronunciation"), trend: trend() },
        professionalTone: { current: avg("professionalTone"), trend: trend() },
      },
      strengths: ["Consistent practice", "Engagement with feedback"],
      weaknesses: ["Continue building fluency"],
      recommendations: [
        "Practice 15 minutes daily",
        "Try a mix of essay and JAM sessions",
      ],
      nextMilestones: ["Reach an average score of 80+"],
      personalizedTips: ["Read aloud daily", "Record and review weekly"],
    };
  }
}

// ─── Internal normalizers ────────────────────────────────────────────────
function clamp(n: unknown): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.min(100, Math.max(0, Math.round(v)));
}

function normalizeBreakdown(
  b: Partial<EssayAnalysis["skillBreakdown"]> | undefined,
): EssayAnalysis["skillBreakdown"] {
  return {
    accuracy: clamp(b?.accuracy),
    clarity: clamp(b?.clarity),
    fluency: clamp(b?.fluency),
    pronunciation: clamp(b?.pronunciation),
    professionalTone: clamp(b?.professionalTone),
  };
}

function normalizeEssay(r: Partial<EssayAnalysis>): EssayAnalysis {
  return {
    score: clamp(r.score),
    strengths: Array.isArray(r.strengths) ? r.strengths : [],
    improvements: Array.isArray(r.improvements) ? r.improvements : [],
    detailed_feedback: r.detailed_feedback || "",
    skillBreakdown: normalizeBreakdown(r.skillBreakdown),
  };
}

function normalizeVoice(r: Partial<VoiceAnalysis>): VoiceAnalysis {
  return {
    score: clamp(r.score),
    strengths: Array.isArray(r.strengths) ? r.strengths : [],
    improvements: Array.isArray(r.improvements) ? r.improvements : [],
    detailed_feedback: r.detailed_feedback || "",
    transcript: r.transcript,
    skillBreakdown: normalizeBreakdown(r.skillBreakdown),
  };
}
