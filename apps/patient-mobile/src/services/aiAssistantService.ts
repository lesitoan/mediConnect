import { apiRequest } from './apiClient';

export type AiChatSource = {
  id: string;
  title: string;
};

export type AiChatResponse = {
  answer: string;
  intent: string;
  sources: AiChatSource[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mapChatResponse(value: unknown): AiChatResponse {
  if (
    !isRecord(value) ||
    typeof value.answer !== 'string' ||
    typeof value.intent !== 'string' ||
    !Array.isArray(value.sources)
  ) {
    throw new Error('Trợ lý AI trả về dữ liệu không hợp lệ.');
  }

  const sources = value.sources.map((source) => {
    if (
      !isRecord(source) ||
      typeof source.id !== 'string' ||
      typeof source.title !== 'string'
    ) {
      throw new Error('Trợ lý AI trả về nguồn tham khảo không hợp lệ.');
    }
    return { id: source.id, title: source.title };
  });

  return {
    answer: value.answer,
    intent: value.intent,
    sources,
  };
}

export async function sendAiChat(
  message: string,
  reset: boolean,
  signal?: AbortSignal,
): Promise<AiChatResponse> {
  const response = await apiRequest<unknown>(
    '/ai-assistant/chat',
    {
      method: 'POST',
      body: JSON.stringify({ message, reset }),
      signal,
    },
    { authRequired: false },
  );
  return mapChatResponse(response);
}
