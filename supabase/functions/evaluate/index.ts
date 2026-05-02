// Lovable AI Gateway evaluation endpoint
// Handles essay, JAM (text), conversation answer, voice (audio) and comprehensive review.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

const TEXT_MODEL = "google/gemini-2.5-flash";
// Audio multimodal capable model:
const AUDIO_MODEL = "google/gemini-2.5-flash";

function extractJson(text: string): any {
  if (!text) throw new Error("Empty AI response");
  // Strip code fences
  const cleaned = text.replace(/```json\s*/gi, "").replace(/```/g, "");
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No JSON found in AI response");
  return JSON.parse(match[0]);
}

async function callGateway(body: Record<string, unknown>) {
  const resp = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    if (resp.status === 429) {
      throw new Response(
        JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (resp.status === 402) {
      throw new Response(
        JSON.stringify({ error: "AI credits exhausted. Please add credits in Workspace Settings." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    console.error("Gateway error", resp.status, txt);
    throw new Error(`AI gateway error ${resp.status}`);
  }

  const data = await resp.json();
  return data.choices?.[0]?.message?.content ?? "";
}

async function evaluateEssay(topic: string, essay: string) {
  const prompt = `You are an expert IELTS examiner grading an essay.
Topic: "${topic}"

Student Essay:
"""
${essay}
"""

Evaluate based on structure, grammar, vocabulary, and relevance to the topic.

Return ONLY a valid JSON object:
{
  "score": <0-100 overall quality>,
  "strengths": ["<string>", "<string>", "<string>"],
  "improvements": ["<string>", "<string>", "<string>"],
  "detailed_feedback": "<2-3 sentences of constructive feedback>",
  "skillBreakdown": {
    "accuracy": <0-100>,
    "clarity": <0-100>,
    "fluency": <0-100>,
    "pronunciation": 100,
    "professionalTone": <0-100>
  }
}`;

  const text = await callGateway({
    model: TEXT_MODEL,
    messages: [
      { role: "system", content: "You are a strict but fair English communication examiner. Reply with strict JSON only." },
      { role: "user", content: prompt },
    ],
  });
  return extractJson(text);
}

async function evaluateJAM(topic: string, transcript: string, durationSeconds: number) {
  const hasContent = transcript.trim().length > 0;
  const prompt = `You are an expert public speaking coach. A student completed a "Just a Minute" speaking exercise.
Topic: "${topic}"
Duration: ${durationSeconds} seconds.

Student Transcript:
"""
${hasContent ? transcript : "[SILENCE]"}
"""

If transcript is empty/[SILENCE], all scores MUST be 0.

Return ONLY valid JSON:
{
  "score": <0-100>,
  "strengths": ["<string>"],
  "improvements": ["<string>"],
  "detailed_feedback": "<2-3 sentences referencing actual words>",
  "skillBreakdown": {
    "accuracy": <0-100>,
    "clarity": <0-100>,
    "fluency": <0-100>,
    "pronunciation": <0-100>,
    "professionalTone": <0-100>
  }
}`;

  const text = await callGateway({
    model: TEXT_MODEL,
    messages: [
      { role: "system", content: "Strict JSON only." },
      { role: "user", content: prompt },
    ],
  });
  return extractJson(text);
}

async function evaluateVoice(
  topic: string,
  audioBase64: string,
  mimeType: string,
  durationSeconds: number,
) {
  const prompt = `You are an expert spoken English evaluator.
The audio is a "Just a Minute" session. The speaker was asked to speak for ${durationSeconds} seconds on: "${topic}".

1) Transcribe the audio verbatim.
2) Evaluate the spoken performance.

Return ONLY valid JSON:
{
  "transcript": "<verbatim transcription>",
  "score": <0-100>,
  "strengths": ["<s1>", "<s2>", "<s3>"],
  "improvements": ["<i1>", "<i2>", "<i3>"],
  "detailed_feedback": "<2-3 sentences>",
  "skillBreakdown": {
    "accuracy": <0-100>,
    "clarity": <0-100>,
    "fluency": <0-100>,
    "pronunciation": <0-100>,
    "professionalTone": <0-100>
  }
}`;

  const text = await callGateway({
    model: AUDIO_MODEL,
    messages: [
      { role: "system", content: "Strict JSON only." },
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "input_audio",
            input_audio: { data: audioBase64, format: mimeType.includes("wav") ? "wav" : "webm" },
          },
        ],
      },
    ],
  });
  return extractJson(text);
}

async function evaluateConversation(
  questionText: string,
  expectedAnswer: string,
  questionType: string,
  transcript: string,
) {
  const hasContent = transcript.trim().length > 0;
  const prompt = `You are an expert workplace English coach evaluating a student's spoken answer.

Question: "${questionText}"
Expected key points: "${expectedAnswer}"
Question type: ${questionType}

Student transcript: ${hasContent ? `"${transcript}"` : "[NO ANSWER DETECTED]"}

If transcript is empty, all scores MUST be 0.

Return ONLY valid JSON:
{
  "accuracy": <0-100>,
  "fluency": <0-100>,
  "clarity": <0-100>,
  "relevance": <0-100>,
  "overallScore": <0-100>,
  "feedback": "<1-2 sentences referencing actual words>",
  "keyPointsCovered": ["<string>"],
  "keyPointsMissed": ["<string>"]
}`;

  const text = await callGateway({
    model: TEXT_MODEL,
    messages: [
      { role: "system", content: "Strict JSON only." },
      { role: "user", content: prompt },
    ],
  });
  return extractJson(text);
}

async function evaluateReadAloud(sentence: string, transcript: string) {
  const hasContent = transcript.trim().length > 0;
  const prompt = `You are an expert pronunciation and reading-fluency evaluator.
The student was asked to read the following sentence aloud, exactly as written:

Reference sentence:
"""
${sentence}
"""

Student transcript (from speech-to-text):
"""
${hasContent ? transcript : "[NO SPEECH DETECTED]"}
"""

If transcript is empty/[NO SPEECH DETECTED], every score MUST be 0.

Compare the transcript to the reference word-by-word. Penalise missing words, added words,
substituted words, and misread words. Reward exact matches. Minor punctuation/case differences
are fine.

Return ONLY valid JSON:
{
  "score": <0-100 overall reading accuracy>,
  "wordAccuracy": <0-100 percent of reference words read correctly>,
  "missedWords": ["<word>"],
  "extraWords": ["<word>"],
  "isPerfect": <true|false, true ONLY if transcript matches reference word-for-word ignoring case/punctuation>,
  "strengths": ["<s1>", "<s2>"],
  "improvements": ["<i1>", "<i2>"],
  "detailed_feedback": "<2-3 sentences referencing the actual sentence>",
  "skillBreakdown": {
    "accuracy": <0-100>,
    "clarity": <0-100>,
    "fluency": <0-100>,
    "pronunciation": <0-100>,
    "professionalTone": <0-100>
  }
}`;

  const text = await callGateway({
    model: TEXT_MODEL,
    messages: [
      { role: "system", content: "Strict JSON only." },
      { role: "user", content: prompt },
    ],
  });
  return extractJson(text);
}

async function comprehensiveReview(
  sessionType: string,
  topic: string,
  content: string,
  score: number,
) {
  const prompt = `You are a personalized communication coach. A student completed a ${sessionType} session.
Topic: "${topic}"
Their content/transcript:
"""
${content}
"""
Score achieved: ${score}/100

Return ONLY valid JSON:
{
  "overallAssessment": "<2-3 sentence assessment>",
  "strengths": ["<s1>", "<s2>", "<s3>"],
  "areasForImprovement": ["<a1>", "<a2>", "<a3>"],
  "specificTips": ["<t1>", "<t2>", "<t3>", "<t4>"],
  "skillBreakdown": {
    "accuracy": <0-100>,
    "clarity": <0-100>,
    "fluency": <0-100>,
    "pronunciation": <0-100>,
    "professionalTone": <0-100>
  },
  "nextSteps": ["<n1>", "<n2>"],
  "recommendedPractice": ["<r1>", "<r2>"]
}`;

  const text = await callGateway({
    model: TEXT_MODEL,
    messages: [
      { role: "system", content: "Strict JSON only." },
      { role: "user", content: prompt },
    ],
  });
  return extractJson(text);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!LOVABLE_API_KEY) {
      return new Response(
        JSON.stringify({ error: "LOVABLE_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json();
    const { task } = body;

    let result: unknown;
    switch (task) {
      case "essay":
        result = await evaluateEssay(body.topic, body.essay);
        break;
      case "jam":
        result = await evaluateJAM(body.topic, body.transcript ?? "", Number(body.durationSeconds ?? 60));
        break;
      case "voice":
        result = await evaluateVoice(
          body.topic,
          body.audioBase64,
          body.mimeType ?? "audio/webm",
          Number(body.durationSeconds ?? 60),
        );
        break;
      case "conversation":
        result = await evaluateConversation(
          body.questionText,
          body.expectedAnswer,
          body.questionType ?? "factual",
          body.transcript ?? "",
        );
        break;
      case "read_aloud":
        result = await evaluateReadAloud(body.sentence ?? "", body.transcript ?? "");
        break;
      case "review":
        result = await comprehensiveReview(
          body.sessionType,
          body.topic,
          body.content,
          Number(body.score ?? 0),
        );
        break;
      default:
        return new Response(
          JSON.stringify({ error: `Unknown task: ${task}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    }

    return new Response(JSON.stringify({ data: result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("evaluate error", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
