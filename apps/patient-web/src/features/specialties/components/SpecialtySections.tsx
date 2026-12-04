"use client";

import Link from "next/link";
import { useState } from "react";
import { openAiChat } from "@/components/layout/aiChat";
import {
  ArrowRight,
  Bot,
  CalendarCheck,
  ChevronDown,
  Clock,
  FileText,
  FlaskConical,
  Headset,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  Check,
  Activity,
} from "@/components/layout/icons";
import { sendChat } from "@/features/ai-assistant/services/chatsService";
import { norm } from "../data";
import type { PublicSpecialty } from "../services/specialtiesService";

/* ---------- Hero ---------- */

export function Hero({
  onList,
  onAi,
  specialtyCount,
  doctorCount,
}: {
  onList: () => void;
  onAi: () => void;
  specialtyCount: number | null;
  doctorCount: number | null;
}) {
  return (
    <div className="grid items-center gap-8 py-10 lg:grid-cols-[1.15fr_1fr] lg:py-14">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3.5 py-1.5 text-[10px] font-bold uppercase text-[#0A5A84]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2B6CB0]" />
          Hệ thống y khoa đa chuyên khoa toàn diện
        </span>
        <h1 className="mt-5 text-4xl font-extrabold leading-[1.15] text-slate-900 md:text-5xl">
          Khám Phá Hệ Thống
          <br />
          <span className="text-[#0A5A84]">Chuyên Khoa Y Tế MediConnect</span>
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-slate-600">
          Tra cứu danh sách chuyên khoa và bác sĩ đang hoạt động để tìm dịch vụ phù hợp với nhu cầu
          khám của bạn.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onList}
            className="inline-flex items-center gap-2 rounded-full bg-[#0A5A84] px-6 py-3.5 text-sm font-bold text-white shadow transition hover:bg-[#08486B]"
          >
            Xem danh sách chuyên khoa
            <ChevronDown className="h-4 w-4" />
          </button>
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

      <div className="grid grid-cols-2 gap-4">
        <div className="patient-content-card rounded-2xl bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-[#0A5A84]">
            <Plus className="h-5 w-5" />
          </span>
          <p className="mt-3 text-4xl font-extrabold text-[#0A5A84]">
            {specialtyCount ?? "..."}
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">Chuyên khoa</p>
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            Danh sách chuyên khoa hiện có trên hệ thống.
          </p>
        </div>
        <div className="patient-content-card rounded-2xl bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-[#0A5A84]">
            <Users className="h-5 w-5" />
          </span>
          <p className="mt-3 text-4xl font-extrabold text-[#0A5A84]">
            {doctorCount ?? "..."}
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">Bác sĩ đang hoạt động</p>
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            Có thể chọn bác sĩ khi đặt lịch khám.
          </p>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-4 rounded-2xl bg-[#0A5A84] p-5 text-white shadow-[0_6px_24px_rgba(10,90,132,0.2)]">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <Activity className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-extrabold">Thông tin được cập nhật từ hệ thống</p>
              <p className="mt-1 text-[11px] text-white/75">
                Danh sách chuyên khoa và bác sĩ đang hoạt động được tải trực tiếp từ MediConnect.
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-3xl font-extrabold text-sky-200">
              {specialtyCount ?? "..."}
            </p>
            <p className="text-[9px] font-bold uppercase text-white/75">Chuyên khoa</p>
          </div>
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
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [matchedSpecialties, setMatchedSpecialties] = useState<
    PublicSpecialty[] | null
  >(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    setAiAnswer(null);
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
      setMatchedSpecialties(matchLiveSpecialties(trimmed, specialties));
    } finally {
      clearTimeout(timeout);
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="ai"
      className="scroll-mt-32 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A5A84] via-[#1F6A9C] to-[#2B6CB0] p-6 text-white shadow-lg md:p-10"
    >
      <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-md bg-white/15 px-3 py-1.5 text-[10px] font-bold uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Trợ lý y tế thông minh MediCare AI
          </span>
          <h2 className="mt-4 text-3xl font-extrabold leading-tight">
            Chưa Biết Nên Khám Chuyên Khoa Nào?
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85">
            Mô tả triệu chứng hiện tại của bạn (VD: tức ngực sau gắng sức, đau
            âm ỉ mạn sườn phải, đau đầu chóng mặt kéo dài...). Trợ lý MediCare
            AI sẽ gợi ý chuyên khoa đang hoạt động tại phòng khám phù hợp với
            nhu cầu của bạn.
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
          className="patient-content-card rounded-2xl bg-white p-5 text-slate-800 shadow-xl"
        >
          <p className="flex items-center gap-2 text-sm font-extrabold text-[#0A5A84]">
            <Stethoscope className="h-4 w-4" />
            Thử mô tả nhanh triệu chứng:
          </p>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ví dụ: Tôi bị đau khớp gối khi leo cầu thang kèm sưng nhẹ 2 tuần nay..."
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

          {(aiAnswer || matchedSpecialties) && (
            <div className="mt-3 space-y-2 rounded-lg bg-blue-50 p-3 text-xs">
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
    icon: Check,
    title: "Tiếp Đón & Đăng Ký",
    desc: "Check-in nhanh bằng mã QR đặt lịch trước hoặc căn cước gắn chip tại quầy tiếp đón thông minh. Nhận vòng tay y tế định danh.",
    foot: "Thời gian: ~3-5 phút",
    footIcon: Clock,
  },
  {
    n: "02",
    icon: Stethoscope,
    title: "Thăm Khám Chuyên Gia",
    desc: "Bác sĩ chuyên khoa sâu trực tiếp thăm khám kỹ lưỡng, khai thác tiền sử, lắng nghe triệu chứng và chỉ định xét nghiệm phù hợp.",
    foot: "Phòng khám riêng từ 1-1",
    footIcon: MapPin,
  },
  {
    n: "03",
    icon: FlaskConical,
    title: "Xét Nghiệm & CĐHA",
    desc: "Thực hiện tại Trung tâm xét nghiệm tự động hóa & máy chẩn đoán hình ảnh cao cấp. Kết quả đồng bộ số hóa lên hồ sơ bệnh án.",
    foot: "Hệ thống trả lời tự động",
    footIcon: Activity,
  },
  {
    n: "04",
    icon: FileText,
    title: "Tư Vấn Phác Đồ & Hướng Dẫn",
    desc: "Bác sĩ giải thích tường tận kết quả, đưa ra phác đồ điều trị cá thể hóa, cấp đơn thuốc điện tử và tư vấn lối sống sau khám.",
    foot: "Đồng hành hậu mãi 24/7",
    footIcon: CalendarCheck,
  },
];

export function Journey() {
  return (
    <section className="py-14">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-block rounded-full bg-blue-100 px-4 py-1.5 text-[10px] font-bold uppercase text-[#0A5A84]">
          Quy trình chuẩn hóa quốc tế
        </span>
        <h2 className="mt-4 text-3xl font-extrabold text-slate-900">
          Hành Trình Khám Chữa Bệnh Liên Chuyên Khoa Tối Ưu
        </h2>
        <p className="mt-3 text-sm text-slate-600">
          Trải nghiệm dịch vụ y tế khép kín, không chờ đợi, ứng dụng thẻ bệnh án điện tử và điều
          phối liên khoa thông minh.
        </p>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ n, icon: Ico, title, desc, foot, footIcon: FIco }) => (
          <div
            key={n}
          className="patient-content-card flex flex-col rounded-2xl bg-white p-5"
          >
            <div className="flex items-start justify-between">
              <span className="text-4xl font-extrabold text-[#0A5A84]">{n}</span>
              <Ico className="h-5 w-5 text-[#2B6CB0]" />
            </div>
            <h3 className="mt-3 text-base font-extrabold text-slate-900">{title}</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{desc}</p>
            <p className="mt-auto flex items-center gap-1.5 pt-4 text-[11px] font-bold text-[#0A5A84]">
              <FIco className="h-3.5 w-3.5" />
              {foot}
            </p>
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
            Bạn cần hỗ trợ điều phối lịch khám đa chuyên khoa cùng ngày?
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Đội ngũ điều dưỡng Concierge Care của MediConnect sẽ sắp xếp lộ trình khám khoa học giúp
            bạn tiết kiệm thời gian nhất.
          </p>
        </div>
      </div>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={openAiChat}
          className="rounded-full bg-slate-100 px-5 py-2.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-100"
        >
          Tư vấn cùng Trợ lý AI
        </button>
        <Link
          href="/dat-lich"
          className="rounded-full bg-[#0A5A84] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B]"
        >
          Đặt hẹn ngay
        </Link>
      </div>
    </div>
  );
}
