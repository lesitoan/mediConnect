const EVENT = "open-ai-chat";

/** Mở popup MediCare AI từ bất kỳ nơi nào */
export function openAiChat() {
  window.dispatchEvent(new Event(EVENT));
}

export const OPEN_AI_CHAT_EVENT = EVENT;