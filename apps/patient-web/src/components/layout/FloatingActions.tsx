"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AiChatWidget from "./AiChatWidget";
import { OPEN_AI_CHAT_EVENT } from "./aiChat";
import { Bot, Calendar, Siren } from "./icons";

export default function FloatingActions() {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [hasOpenedChat, setHasOpenedChat] = useState(false);

  useEffect(() => {
    const openChat = () => {
      setHasOpenedChat(true);
      setIsChatOpen(true);
    };

    window.addEventListener(OPEN_AI_CHAT_EVENT, openChat);
    return () => window.removeEventListener(OPEN_AI_CHAT_EVENT, openChat);
  }, []);

  const openChat = () => {
    setHasOpenedChat(true);
    setIsChatOpen(true);
  };

  return (
    <>
      {hasOpenedChat && (
        <AiChatWidget
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
        />
      )}

      {!isChatOpen && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-[calc(env(safe-area-inset-right)+0.75rem)] z-40 flex flex-col items-end gap-2 sm:bottom-5 sm:right-6 sm:gap-3">
          <Link
            href="/dat-lich"
            aria-label="Đặt lịch khám"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xs font-bold text-[#174A8F] shadow-lg ring-1 ring-slate-200 transition hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8F] sm:h-auto sm:w-auto sm:gap-3 sm:py-2 sm:pl-5 sm:pr-2"
          >
            <span className="sr-only sm:not-sr-only">Đặt lịch khám</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 sm:h-9 sm:w-9">
              <Calendar className="h-4 w-4" />
            </span>
          </Link>

          <button
            type="button"
            onClick={openChat}
            aria-haspopup="dialog"
            aria-label="Trợ lý AI"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xs font-bold text-[#174A8F] shadow-lg ring-1 ring-slate-200 transition hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8F] sm:h-auto sm:w-auto sm:gap-3 sm:py-2 sm:pl-5 sm:pr-2"
          >
            <span className="sr-only sm:not-sr-only">Trợ lý AI</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-100 sm:h-9 sm:w-9">
              <Bot className="h-4 w-4" />
            </span>
          </button>

          <a
            href="tel:19008896"
            aria-label="Gọi cấp cứu 24/7"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#B91C1C] text-xs font-bold text-white shadow-lg transition hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 sm:h-auto sm:w-auto sm:gap-3 sm:py-2 sm:pl-5 sm:pr-2"
          >
            <span className="sr-only sm:not-sr-only">Cấp cứu 24/7</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20 sm:h-9 sm:w-9">
              <Siren className="h-4 w-4" />
            </span>
          </a>
        </div>
      )}
    </>
  );
}
