const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';

export interface EssayBackendResponse {
  content: number;
  structure: number;
  grammar: number;
  vocabulary: number;
  originality: number;
  essay_score: number;
  suggestions: string[];
  skill_breakdown: {
    accuracy: number;
    clarity: number;
    fluency: number;
    pronunciation: number;
    professionalTone: number;
  };
}

export interface JamBackendResponse {
  relevance: number;
  coherence: number;
  fluency: number;
  idea_depth: number;
  jam_score: number;
  repetition_penalty: number;
  suggestions: string[];
}

export async function evaluateEssayBackend(prompt: string, essay: string): Promise<EssayBackendResponse> {
  const response = await fetch(`${backendUrl}/evaluate/essay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt, essay }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Essay evaluation failed: ${errorText}`);
  }

  return response.json();
}

export async function evaluateJamBackend(topic: string, audioBlob: Blob): Promise<JamBackendResponse> {
  const formData = new FormData();
  formData.append('topic', topic);

  // Derive a clean extension from the base MIME type (e.g. "audio/webm;codecs=opus" → "webm")
  const baseMime = audioBlob.type.split(';')[0].trim(); // e.g. "audio/webm"
  const ext = baseMime.split('/')[1] || 'webm';          // e.g. "webm"

  // Create a new blob with only the base MIME type (no codec params) so servers parse it correctly
  const cleanBlob = new Blob([audioBlob], { type: baseMime });
  formData.append('file', cleanBlob, `recording.${ext}`);

  const response = await fetch(`${backendUrl}/evaluate/jam`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`JAM evaluation failed: ${errorText}`);
  }

  return response.json();
}
