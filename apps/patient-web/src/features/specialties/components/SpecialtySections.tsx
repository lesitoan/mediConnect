"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { openAiChat } from "@/components/layout/aiChat";
import {
  ArrowRight,
  Bot,
  CalendarCheck,
  ChevronDown,
  FileText,
  Headset,
  MapPin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from "@/components/layout/icons";
import { sendChat } from "@/features/ai-assistant/services/chatsService";
import { norm } from "../data";
import type { PublicSpecialty } from "../services/specialtiesService";

/* ---------- Hero ---------- */

export type DirectoryMode = "SPECIALTIES" | "DOCTORS";

export function Hero({
  onList,
  onAi,
  directoryMode,
  specialtyCount,
  doctorCount,
}: {
  onList: (mode: DirectoryMode) => void;
  onAi: () => void;
  directoryMode: DirectoryMode;
  specialtyCount: number | null;
  doctorCount: number | null;
}) {
  const listMenuRef = useRef<HTMLDetailsElement>(null);

  const selectDirectoryMode = (mode: DirectoryMode) => {
    if (listMenuRef.current) listMenuRef.current.open = false;
    onList(mode);
  };

  return (
    <div className="grid items-center gap-6 py-8 lg:grid-cols-[1.2fr_1fr] lg:gap-10 lg:py-10">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3.5 py-1.5 text-[10px] font-bold uppercase text-[#0A5A84]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2B6CB0]" />
          Danh sách đang tiếp nhận
        </span>
        <h1 className="patient-page-title mt-4 max-w-2xl">
          Khám phá chuyên khoa
        </h1>
        <p className="patient-page-description max-w-xl">
          Tìm chuyên khoa hoặc bác sĩ, xem thông tin cơ bản và chọn lịch khám
          phù hợp.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <details ref={listMenuRef} className="relative">
            <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-full bg-[#0A5A84] px-6 py-3.5 text-sm font-bold text-white shadow transition hover:bg-[#08486B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5A84]">
              Xem danh sách{" "}
              {directoryMode === "SPECIALTIES" ? "chuyên khoa" : "bác sĩ"}
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-blue-100 bg-white p-2 shadow-xl">
              <button
                type="button"
                onClick={() => selectDirectoryMode("SPECIALTIES")}
                className="flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-[#174A8F]"
              >
                Xem chuyên khoa
                {directoryMode === "SPECIALTIES" && (
                  <span className="text-xs font-medium text-[#2B6CB0]">
                    Đang chọn
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => selectDirectoryMode("DOCTORS")}
                className="flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-[#174A8F]"
              >
                Xem danh sách bác sĩ
                {directoryMode === "DOCTORS" && (
                  <span className="text-xs font-medium text-[#2B6CB0]">
                    Đang chọn
                  </span>
                )}
              </button>
            </div>
          </details>
          <button
            type="button"
            onClick={onAi}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-[#0A5A84] transition hover:bg-blue-50"
          >
            <Sparkles className="h-4 w-4" />
            Gợi ý khoa khám bằng AI
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="patient-content-card rounded-2xl bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-[#0A5A84]">
            <Plus className="h-5 w-5" />
          </span>
          <p className="mt-3 text-2xl font-extrabold text-[#0A5A84] sm:text-3xl">
            {specialtyCount ?? "—"}
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">Chuyên khoa</p>
        </div>
        <div className="patient-content-card rounded-2xl bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-[#0A5A84]">
            <Users className="h-5 w-5" />
          </span>
          <p className="mt-3 text-2xl font-extrabold text-[#0A5A84] sm:text-3xl">
            {doctorCount ?? "—"}
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">Bác sĩ đang hoạt động</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- Gợi ý khoa bằng mô tả triệu chứng ---------- */

function matchLiveSpecialties(
  input: string,
  specialties: PublicSpecialty[],
): PublicSpecialty[] {
  const normalized = norm(input);
  if (!normalized || specialties.length === 0) return [];
  const words = normalized.split(/\s+/).filter((word) => word.length >= 2);
  if (words.length === 0) return [];

  return specialties
    .map((specialty) => {
      const haystack = norm(
        `${specialty.name} ${specialty.code} ${specialty.description ?? ""}`,
      );
      const score = words.reduce(
        (total, word) => total + (haystack.includes(word) ? 1 : 0),
        0,
      );
      return { specialty, score };
    })
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score)
    .slice(0, 3)
    .map(({ specialty }) => specialty);
}

export function AiSymptomBanner({
  specialties,
}: {
  specialties: PublicSpecialty[];
}) {
  const examples = [
    "Đau khớp gối khi đi lại",
    "Mắt mờ khi đọc chữ",
    "Đau họng kéo dài",
  ];
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [matchedSpecialties, setMatchedSpecialties] = useState<
    PublicSpecialty[] | null
  >(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    setAiAnswer(null);
    setAiUnavailable(false);
    setMatchedSpecialties(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await sendChat(
        `Tôi có triệu chứng sau, hãy gợi ý chuyên khoa phù hợp tại phòng khám: ${trimmed}`,
        false,
        controller.signal,
      );
      setAiAnswer(response.answer);
      const matchedFromReply = matchLiveSpecialties(
        `${trimmed} ${response.answer}`,
        specialties,
      );
      setMatchedSpecialties(matchedFromReply);
    } catch {
      setAiUnavailable(true);
      setMatchedSpecialties(matchLiveSpecialties(trimmed, specialties));
    } finally {
      clearTimeout(timeout);
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="ai"
      className="scroll-mt-32 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A5A84] via-[#1F6A9C] to-[#2B6CB0] p-5 text-white shadow-lg sm:p-6 md:p-8"
    >
      <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-md bg-white/15 px-3 py-1.5 text-[10px] font-bold uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Trợ lý y tế thông minh MediCare AI
          </span>
          <h2 className="mt-4 text-2xl font-extrabold leading-tight sm:text-3xl">
            Chưa Biết Nên Khám Chuyên Khoa Nào?
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-white/85">
            Mô tả ngắn triệu chứng để nhận gợi ý chuyên khoa đang hoạt động.
            Đây chỉ là hướng tham khảo, không thay thế chẩn đoán của bác sĩ.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={openAiChat}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-50"
            >
              <Bot className="h-4 w-4" />
              Tư vấn cùng MediCare AI ngay
            </button>
            <a
              href="tel:1900986868"
              className="inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-3 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              <Headset className="h-4 w-4" />
              Tổng đài tư vấn: 1900 986 868
            </a>
          </div>
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="patient-content-card rounded-2xl bg-white p-4 text-slate-800 shadow-xl sm:p-5"
        >
          <p className="flex items-center gap-2 text-sm font-extrabold text-[#0A5A84]">
            <Stethoscope className="h-4 w-4" />
            Ví dụ triệu chứng
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setText(example)}
                className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-[#174A8F] transition hover:bg-blue-100"
              >
                {example}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Mô tả triệu chứng của bạn..."
            aria-label="Mô tả triệu chứng"
            className="mt-3 w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs outline-none transition placeholder:text-slate-400 focus:border-[#2B6CB0] focus:bg-white focus:ring-2 focus:ring-[#2B6CB0]/20"
          />
          <button
            type="submit"
            disabled={!text.trim() || isSubmitting}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A5A84] py-3 text-xs font-bold text-white transition hover:bg-[#08486B] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Send className="h-4 w-4" />
            {isSubmitting ? "Đang phân tích..." : "Gợi ý chuyên khoa ngay"}
          </button>

          {(aiAnswer || matchedSpecialties || aiUnavailable) && (
            <div
              aria-live="polite"
              className="mt-3 space-y-2 rounded-lg bg-blue-50 p-3 text-sm"
            >
              {aiUnavailable && (
                <p role="status" className="text-slate-700">
                  Trợ lý AI hiện chưa phản hồi. Các chuyên khoa bên dưới được
                  gợi ý theo từ khóa; bạn có thể liên hệ tổng đài để được hướng
                  dẫn thêm.
                </p>
              )}
              {aiAnswer && (
                <p className="whitespace-pre-line leading-relaxed text-slate-700">
                  {aiAnswer}
                </p>
              )}
              {matchedSpecialties && matchedSpecialties.length > 0 ? (
                <div>
                  <p className="font-bold text-[#0A5A84]">
                    Chuyên khoa liên quan tại phòng khám:
                  </p>
                  <ul className="mt-1.5 space-y-1.5">
                    {matchedSpecialties.map((specialty) => (
                      <li key={specialty.id}>
                        <Link
                          href={`/dat-lich?specialty=${encodeURIComponent(specialty.id)}`}
                          className="inline-flex items-center gap-1.5 font-bold text-[#0A5A84] hover:underline"
                        >
                          {specialty.name} (Phòng {specialty.roomCode})
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : !aiAnswer ? (
                <p className="text-slate-600">
                  Chưa tìm được chuyên khoa khớp trực tiếp. Bạn có thể mở Trợ lý
                  AI hoặc gọi tổng đài 1900 986 868 để được hướng dẫn.
                </p>
              ) : null}
            </div>
          )}

          <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] italic text-slate-500">
            <ShieldCheck className="h-3 w-3" />
            Gợi ý chỉ mang tính định hướng, không thay thế chẩn đoán của bác sĩ.
          </p>
        </form>
      </div>
    </section>
  );
}

/* ---------- Hành trình khám chữa bệnh ---------- */

const STEPS = [
  {
    n: "01",
    icon: Search,
    title: "Chọn chuyên khoa",
    desc: "Xem thông tin chuyên khoa đang hoạt động và chọn dịch vụ phù hợp.",
  },
  {
    n: "02",
    icon: CalendarCheck,
    title: "Chọn bác sĩ và lịch",
    desc: "Chọn bác sĩ cùng khung giờ đang còn chỗ trên hệ thống.",
  },
  {
    n: "03",
    icon: MapPin,
    title: "Đến phòng khám",
    desc: "Cung cấp thông tin lịch hẹn tại quầy tiếp nhận và làm theo hướng dẫn.",
  },
  {
    n: "04",
    icon: FileText,
    title: "Theo dõi sau khám",
    desc: "Xem lịch sử khám và hồ sơ sức khỏe khi thông tin đã được cập nhật.",
  },
];

export function Journey() {
  return (
    <section className="py-12 md:py-14">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-block rounded-full bg-blue-100 px-4 py-1.5 text-[10px] font-bold uppercase text-[#0A5A84]">
          Quy trình cơ bản
        </span>
        <h2 className="patient-section-title mt-4">
          Các bước khám tại MediConnect
        </h2>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          Quy trình cụ thể có thể thay đổi theo dịch vụ và hướng dẫn tại phòng
          khám.
        </p>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ n, icon: Icon, title, desc }) => (
          <div
            key={n}
            className="patient-content-card flex min-h-48 flex-col rounded-2xl bg-white p-5"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-[#174A8F]">
                {n}
              </span>
              <Icon className="h-5 w-5 text-[#2B6CB0]" />
            </div>
            <h3 className="mt-3 text-base font-extrabold text-slate-900">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Thanh hỗ trợ điều phối ---------- */

export function ConciergeBar() {
  return (
    <div className="patient-content-card flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[#0A5A84]">
          <Headset className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <p className="text-base font-extrabold text-slate-900">
            Cần hỗ trợ trước khi đặt lịch?
          </p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
            Liên hệ tổng đài để được hướng dẫn về lịch khám và quy trình tiếp
            nhận.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <a
          href="tel:1900986868"
          className="rounded-full border border-[#174A8F] px-5 py-2.5 text-sm font-bold text-[#174A8F] transition hover:bg-blue-50"
        >
          Gọi tổng đài
        </a>
        <Link
          href="/dat-lich"
          className="rounded-full bg-[#174A8F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#123E78]"
        >
          Đặt lịch khám
        </Link>
      </div>
    </div>
  );
}
