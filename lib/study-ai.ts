import 'server-only';

export function studyAiEnabled() {
  return process.env.TYPEREADY_ENABLE_STUDY_AI === '1' && Boolean(process.env.OPENAI_API_KEY && process.env.TYPEREADY_AI_MODEL);
}

export async function studyAi(instructions: string, input: unknown, json = false) {
  if (!studyAiEnabled()) return null;
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: process.env.TYPEREADY_AI_MODEL, store: false, instructions,
        input: JSON.stringify(input), max_output_tokens: 1600,
        ...(json ? { text: { format: { type: 'json_object' } } } : {}),
      }),
    });
    if (!response.ok) return null;
    const result = await response.json() as {
      status?: string;
      output?: { type: string; content?: { type: string; text?: string }[] }[];
    };
    if (result.status !== 'completed') return null;
    const answer = result.output?.filter((item) => item.type === 'message')
      .flatMap((item) => item.content ?? []).filter((item) => item.type === 'output_text')
      .map((item) => item.text).join('').trim();
    return answer || null;
  } catch {
    return null;
  }
}
