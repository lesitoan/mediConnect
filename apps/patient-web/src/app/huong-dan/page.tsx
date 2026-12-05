import Link from "next/link";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarCheck,
  Check,
  ClipboardList,
  Clock,
  FileText,
  Info,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
  Stethoscope,
} from "@/components/layout/icons";

type GuideStep = {
  title: string;
  body: string;
  icon: typeof Search;
};

type GuideSection =
  | {
      id: "booking" | "examination";
      icon: typeof CalendarCheck | typeof Stethoscope;
      title: string;
      introduction: string;
      items: GuideStep[];
    }
  | {
      id: "policies" | "time-notes";
      icon: typeof ShieldCheck | typeof Clock;
      title: string;
      introduction: string;
      items: {
        title: string;
        body: string;
        importance?: "IMPORTANT" | "WARNING";
      }[];
    };

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "policies",
    icon: ShieldCheck,
    title: "Quy định và chính sách",
    introduction:
      "Vui lòng đọc các nguyên tắc dưới đây trước khi đặt lịch và đến khám. Thông tin trên phiếu hẹn và thông báo của phòng khám được ưu tiên khi có thay đổi.",
    items: [
      {
        title: "Tài khoản và thông tin cá nhân",
        body: "Cung cấp thông tin chính xác khi đăng ký, đặt lịch và cập nhật hồ sơ. Tự bảo vệ mật khẩu và mã xác thực; không chia sẻ thông tin đăng nhập với người khác.",
      },
      {
        title: "Xác nhận lịch hẹn",
        body: "Lịch hẹn được ghi nhận khi hệ thống báo đặt lịch thành công. Sau khi hoàn tất, mở mục Lịch sử & Lịch hẹn để kiểm tra ngày, giờ, bác sĩ và trạng thái lịch.",
        importance: "IMPORTANT",
      },
      {
        title: "Đổi hoặc hủy lịch",
        body: "Gửi yêu cầu đổi hoặc hủy tối thiểu 2 giờ trước giờ khám. Mỗi lịch hẹn được đổi tối đa 2 lần. Yêu cầu hủy muộn không được hoàn tiền. Với lịch có nhiều phiên khám hoặc khi không thao tác được trên cổng, vui lòng liên hệ lễ tân.",
        importance: "WARNING",
      },
      {
        title: "Phạm vi hỗ trợ của Trợ lý AI",
        body: "Trợ lý AI hỗ trợ tra cứu bác sĩ, chuyên khoa và hướng dẫn đi khám. Hiện tại, trợ lý chưa thực hiện đặt, đổi hoặc hủy lịch; các thao tác này cần thực hiện trên cổng bệnh nhân.",
        importance: "IMPORTANT",
      },
    ],
  },
  {
    id: "booking",
    icon: CalendarCheck,
    title: "Quy trình đặt lịch",
    introduction:
      "Bạn có thể đặt lịch từ mục Đặt lịch khám trên thanh điều hướng hoặc từ các nút đặt lịch trên trang.",
    items: [
      {
        title: "Chọn nhu cầu khám",
        body: "Chọn chuyên khoa và bác sĩ phù hợp. Nếu chưa biết nên chọn chuyên khoa nào, xem mô tả chuyên khoa hoặc dùng Trợ lý AI để tra cứu thông tin.",
        icon: Search,
      },
      {
        title: "Chọn ngày và giờ còn trống",
        body: "Chọn ngày khám, sau đó chọn một khung giờ đang được hệ thống hiển thị là còn chỗ. Lịch trống có thể thay đổi khi có người khác đặt; hãy kiểm tra lại thông tin trước khi xác nhận.",
        icon: CalendarCheck,
      },
      {
        title: "Kiểm tra thông tin và xác nhận",
        body: "Làm theo yêu cầu đăng nhập hoặc xác thực trên màn hình. Kiểm tra thông tin người khám, chuyên khoa, bác sĩ, ngày và giờ, rồi gửi yêu cầu đặt lịch.",
        icon: BadgeCheck,
      },
      {
        title: "Kiểm tra kết quả đặt lịch",
        body: "Chỉ xem lịch là hoàn tất khi hệ thống thông báo thành công. Mở mục Lịch sử & Lịch hẹn để xem chi tiết và lưu lại mã hoặc mã QR của lịch hẹn nếu hệ thống cung cấp.",
        icon: FileText,
      },
    ],
  },
  {
    id: "examination",
    icon: Stethoscope,
    title: "Quy trình khám",
    introduction:
      "Quy trình dưới đây giúp bạn chuẩn bị từ lúc đến phòng khám đến khi hoàn tất lượt khám.",
    items: [
      {
        title: "Đến quầy tiếp nhận",
        body: "Khi đến phòng khám, mở thông tin lịch hẹn hoặc mã QR nếu có và cung cấp mã lịch hẹn cho nhân viên để được hướng dẫn check-in.",
        icon: MapPin,
      },
      {
        title: "Check-in và theo dõi lượt",
        body: "Sau khi check-in thành công, theo dõi số thứ tự và hướng dẫn tại khu vực chờ. Hãy chú ý khi nhân viên gọi tên hoặc gọi số thứ tự.",
        icon: ClipboardList,
      },
      {
        title: "Khám với bác sĩ",
        body: "Đến phòng khám theo hướng dẫn khi tới lượt. Trao đổi tình trạng sức khỏe và cung cấp các thông tin liên quan để bác sĩ đánh giá.",
        icon: Stethoscope,
      },
      {
        title: "Theo dõi kết quả sau khám",
        body: "Thực hiện hướng dẫn tiếp theo của bác sĩ và nhân viên phòng khám. Hồ sơ hoặc kết quả được cung cấp trên cổng có thể xem trong mục Hồ sơ sức khỏe khi đã được cập nhật.",
        icon: FileText,
      },
    ],
  },
  {
    id: "time-notes",
    icon: Clock,
    title: "Lưu ý về thời gian và giờ giấc",
    introduction:
      "Hãy dựa vào giờ được ghi trên lịch hẹn đã xác nhận; giờ làm việc chung không thay thế cho khung giờ khám cụ thể của bạn.",
    items: [
      {
        title: "Giờ làm việc",
        body: "Giờ làm việc đang được công bố trên cổng: Thứ 2 đến Chủ nhật, 08:00–12:00 và 13:00–18:00. Khung giờ nhận khám có thể khác theo chuyên khoa, bác sĩ hoặc ngày cụ thể; hãy kiểm tra các lựa chọn còn trống khi đặt lịch.",
        importance: "IMPORTANT",
      },
      {
        title: "Có mặt trước giờ hẹn",
        body: "Nên đến sớm để có thời gian làm thủ tục tiếp nhận và check-in. Nếu cần xác nhận giờ hoạt động trong ngày hoặc lịch có thay đổi, liên hệ tổng đài 1900 986 868 trước khi đến.",
        importance: "IMPORTANT",
      },
      {
        title: "Đến trễ hoặc lỡ lịch",
        body: "Nếu đến trễ quá 15 phút kể từ giờ hẹn, lịch sẽ tự chuyển sang trạng thái bị bỏ qua và bạn không thể check-in lại. Khi đó, bạn cần đặt lịch mới.",
        importance: "WARNING",
      },
      {
        title: "Đổi hoặc hủy sát giờ",
        body: "Yêu cầu đổi hoặc hủy cần được thực hiện ít nhất 2 giờ trước giờ khám và mỗi lịch chỉ được đổi tối đa 2 lần. Nếu đã quá hạn hoặc không thao tác được, liên hệ lễ tân để được hướng dẫn.",
        importance: "WARNING",
      },
    ],
  },
];

function GuideFlow({ items }: { items: GuideStep[] }) {
  return (
    <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item, index) => (
        <article
          key={item.title}
          className="patient-content-card flex min-h-48 flex-col rounded-2xl bg-white p-5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-base font-bold text-[#174A8F]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <item.icon className="h-5 w-5 text-[#2B6CB0]" />
          </div>
          <h3 className="mt-5 text-base font-extrabold leading-6 text-slate-900">
            {item.title}
          </h3>
          <p className="mt-3 flex-1 text-sm leading-7 text-slate-600">
            {item.body}
          </p>
        </article>
      ))}
    </div>
  );
}

export default function GuidePage() {
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentLabel="Hướng dẫn" />
      <div className="patient-page-container py-8 md:py-10">
        <article className="patient-page-panel w-full p-5 sm:p-8 lg:p-10">
          <header>
            <p className="text-xs font-bold uppercase tracking-wide text-[#2B6CB0]">
              MediConnect
            </p>
            <h1 className="patient-page-title mt-2">
              Hướng dẫn đặt lịch và đi khám
            </h1>
            <p className="patient-page-description mt-3">
              Tìm hiểu quy định sử dụng cổng bệnh nhân, các bước đặt lịch, quy
              trình tiếp nhận và những lưu ý cần biết về giờ khám.
            </p>
          </header>

          <div className="mt-10 space-y-10">
            {GUIDE_SECTIONS.map((section, index) => {
              const SectionIcon = section.icon;
              return (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-32 rounded-2xl border border-blue-100 bg-white p-5 sm:p-7"
                >
                  <header className="flex items-center gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#174A8F]">
                      <SectionIcon className="h-6 w-6" />
                    </span>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#2B6CB0]">
                        Phần {index + 1}
                      </p>
                      <h2 className="patient-section-title mt-1">
                        {section.title}
                      </h2>
                    </div>
                  </header>
                  <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-100 bg-[#F6FAFE] p-4">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2B6CB0]" />
                    <p className="text-sm leading-7 text-slate-700">
                      {section.introduction}
                    </p>
                  </div>
                  {section.id === "booking" ||
                  section.id === "examination" ? (
                    <GuideFlow items={section.items} />
                  ) : (
                    <div className="mt-5 grid gap-3 md:grid-cols-2">
                      {section.items.map((item) => {
                        const importance =
                          "importance" in item ? item.importance : undefined;
                        const isWarning = importance === "WARNING";
                        const isImportant = importance === "IMPORTANT";
                        const ItemIcon = isWarning
                          ? AlertTriangle
                          : isImportant
                            ? Info
                            : Check;
                        const itemTone = isWarning
                          ? "border-red-200 bg-red-50/70"
                          : isImportant
                            ? "border-blue-100 bg-[#F6FAFE]"
                            : "border-slate-100 bg-white";
                        const iconTone = isWarning
                          ? "bg-red-100 text-red-700"
                          : isImportant
                            ? "bg-blue-100 text-[#174A8F]"
                            : "bg-slate-100 text-slate-500";
                        return (
                          <article
                            key={item.title}
                            className={`rounded-xl border p-4 sm:p-5 ${itemTone}`}
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconTone}`}
                              >
                                <ItemIcon className="h-4 w-4" />
                              </span>
                              <div>
                                <h3
                                  className={`text-sm font-bold ${
                                    isWarning
                                      ? "text-red-800"
                                      : "text-slate-900"
                                  }`}
                                >
                                  {item.title}
                                </h3>
                                {isWarning && (
                                  <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                    Lưu ý quan trọng
                                  </span>
                                )}
                                <p className="mt-1.5 text-sm leading-7 text-slate-600">
                                  {item.body}
                                </p>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                  {section.id === "policies" && (
                    <p className="mt-5 text-sm leading-7 text-slate-600">
                      Xem thêm:{" "}
                      <Link
                        href="/dieu-khoan"
                        className="font-semibold text-[#0A5A84] hover:underline"
                      >
                        Điều khoản sử dụng
                      </Link>
                      ,{" "}
                      <Link
                        href="/chinh-sach-bao-mat"
                        className="font-semibold text-[#0A5A84] hover:underline"
                      >
                        Chính sách bảo mật
                      </Link>{" "}
                      và{" "}
                      <Link
                        href="/dieu-khoan-chia-se-ho-so"
                        className="font-semibold text-[#0A5A84] hover:underline"
                      >
                        điều khoản chia sẻ hồ sơ
                      </Link>
                      .
                    </p>
                  )}
                </section>
              );
            })}
          </div>

          <div className="mt-10 flex items-start gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#174A8F]">
              <PhoneCall className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Cần hỗ trợ thêm?
              </h2>
              <p className="mt-2 text-sm leading-7 text-slate-600">
                Gọi tổng đài MediConnect theo số{" "}
                <a
                  href="tel:1900986868"
                  className="font-bold text-[#0A5A84] hover:underline"
                >
                  1900 986 868
                </a>{" "}
                hoặc xem lịch hẹn trong tài khoản của bạn.
              </p>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
