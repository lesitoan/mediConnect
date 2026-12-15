"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import { useAuth } from "@/features/auth/useAuth";
import {
  getPatientInvoice,
  getPatientInvoices,
  type PatientInvoice,
  type PatientInvoiceDetail,
} from "../services/invoicesService";

const PAGE_SIZE = 10;
const CLINIC_TIME_ZONE = "Asia/Ho_Chi_Minh";
const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#2B6CB0] focus:ring-2 focus:ring-[#2B6CB0]/20";

function formatAmount(value: string) {
  return `${new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0,
  }).format(Number(value))} đ`;
}

function formatDate(value: string | null) {
  if (!value) return "Chưa cập nhật";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: CLINIC_TIME_ZONE,
  }).format(new Date(value));
}

function getPaymentStatusLabel(status: PatientInvoice["paymentStatus"]) {
  if (status === "OVERPAID") return "Đã thanh toán dư";
  if (status === "PARTIALLY_REFUNDED") return "Đã hoàn một phần";
  return "Đã thanh toán";
}

function getPaymentStatusClass(status: PatientInvoice["paymentStatus"]) {
  if (status === "OVERPAID") return "bg-blue-50 text-blue-700";
  if (status === "PARTIALLY_REFUNDED") return "bg-amber-50 text-amber-800";
  return "bg-emerald-50 text-emerald-700";
}

function InvoiceDetailsModal({
  invoice,
  onClose,
}: {
  invoice: PatientInvoiceDetail;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-details-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5"
    >
      <section
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Hóa đơn #{invoice.invoiceCode}
            </p>
            <h2
              id="invoice-details-title"
              className="mt-1 text-xl font-extrabold text-[#102B55]"
            >
              Chi tiết thanh toán
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-lg text-slate-500 hover:bg-slate-100"
          >
            Đóng
          </button>
        </div>

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Mã phiên khám</dt>
            <dd className="mt-1 font-bold text-slate-800">
              {invoice.appointmentCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {invoice.appointmentAt ? "Ngày khám" : "Ngày lập hóa đơn"}
            </dt>
            <dd className="mt-1 font-bold text-slate-800">
              {formatDate(invoice.appointmentAt ?? invoice.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Chuyên khoa</dt>
            <dd className="mt-1 font-bold text-slate-800">
              {invoice.specialtyName ?? "Chưa cập nhật"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Bác sĩ</dt>
            <dd className="mt-1 font-bold text-slate-800">
              {invoice.doctorName ?? "Chưa cập nhật"}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <h3 className="text-sm font-extrabold text-[#102B55]">
            Các khoản trên hóa đơn
          </h3>
          <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {invoice.chargeDetails.map((charge, index) => (
              <div
                key={`${charge.code}-${index}`}
                className="flex items-start justify-between gap-4 p-3.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-800">
                    {charge.specialtyName ?? "Phí khám"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Số lượng: {charge.quantity}
                  </p>
                </div>
                <p className="shrink-0 font-bold text-slate-800">
                  {formatAmount(charge.amount)}
                </p>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 bg-blue-50/70 p-3.5 text-sm">
              <span className="font-bold text-slate-700">Tổng hóa đơn</span>
              <span className="font-extrabold text-[#0A5A84]">
                {formatAmount(invoice.totalAmount)}
              </span>
            </div>
            {Number(invoice.refundedAmount) > 0 && (
              <div className="flex items-center justify-between gap-4 p-3.5 text-sm">
                <span className="font-semibold text-slate-600">
                  Đã hoàn tiền
                </span>
                <span className="font-bold text-amber-700">
                  −{formatAmount(invoice.refundedAmount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 p-3.5 text-sm">
              <span className="font-bold text-slate-700">
                Đã thanh toán ròng
              </span>
              <span className="font-extrabold text-emerald-700">
                {formatAmount(invoice.netPaidAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-extrabold text-[#102B55]">
            Giao dịch thành công
          </h3>
          {invoice.transactions.length === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Chưa có giao dịch thành công được ghi nhận.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {invoice.transactions.map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {transaction.transactionType === "REFUND"
                        ? "Hoàn tiền"
                        : "Thanh toán"}
                      {" · "}
                      {transaction.provider}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(transaction.occurredAt)}
                    </p>
                  </div>
                  <p className="font-bold text-slate-800">
                    {transaction.transactionType === "REFUND" ? "−" : ""}
                    {formatAmount(transaction.amount)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

export default function InvoicesPage() {
  const { user, ready } = useAuth();
  const currentYear = new Date().getFullYear();
  const [invoiceIdFromUrl, setInvoiceIdFromUrl] = useState<string | null>(null);
  const [year, setYear] = useState("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invoiceList, setInvoiceList] = useState<Awaited<
    ReturnType<typeof getPatientInvoices>
  > | null>(null);
  const [selectedInvoice, setSelectedInvoice] =
    useState<PatientInvoiceDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const requestedInvoiceId =
      new URLSearchParams(window.location.search).get("invoiceId")?.trim();
    if (!requestedInvoiceId) return;
    let isCurrent = true;
    queueMicrotask(() => {
      if (!isCurrent) return;
      setInvoiceIdFromUrl(requestedInvoiceId);
      setIsLoadingDetail(true);
      setDetailError(null);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !user) return;
    const controller = new AbortController();
    void getPatientInvoices(
      {
        page,
        limit: PAGE_SIZE,
        ...(year ? { year: Number(year) } : {}),
        ...(search ? { search } : {}),
      },
      controller.signal,
    )
      .then((result) => {
        setInvoiceList(result);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải hóa đơn. Vui lòng thử lại.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [ready, user, page, year, search, reloadKey]);

  useEffect(() => {
    if (!ready || !user || !invoiceIdFromUrl) return;
    const controller = new AbortController();
    void getPatientInvoice(invoiceIdFromUrl, controller.signal)
      .then(setSelectedInvoice)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDetailError(
          error instanceof Error
            ? error.message
            : "Không thể tải chi tiết hóa đơn.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingDetail(false);
      });
    return () => controller.abort();
  }, [invoiceIdFromUrl, ready, user]);

  const years = useMemo(
    () => Array.from({ length: 6 }, (_, index) => currentYear - index),
    [currentYear],
  );

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setLoadError(null);
    setPage(1);
    setSearch(searchText.trim());
    setReloadKey((key) => key + 1);
  };

  const handleOpenInvoice = async (invoiceId: string) => {
    setSelectedInvoice(null);
    setDetailError(null);
    setIsLoadingDetail(true);
    try {
      setSelectedInvoice(await getPatientInvoice(invoiceId));
    } catch (error: unknown) {
      setDetailError(
        error instanceof Error
          ? error.message
          : "Không thể tải chi tiết hóa đơn.",
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  if (!ready) return <div className="min-h-[70vh]" aria-hidden="true" />;

  if (!user) {
    return (
      <section className="patient-page flex items-center justify-center px-4 py-16">
        <div className="patient-page-panel w-full max-w-lg p-8 text-center sm:p-10">
          <h1 className="patient-section-title">Vui lòng đăng nhập</h1>
          <p className="mt-3 text-sm text-slate-600">
            Đăng nhập để xem hóa đơn và lịch sử thanh toán của bạn.
          </p>
          <Link
            href="/login?next=%2Fhoa-don"
            className="mt-6 inline-flex rounded-full bg-[#0A5A84] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#08486B]"
          >
            Đăng nhập
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="patient-page">
      <PatientBreadcrumb currentLabel="Hóa đơn đã thanh toán" />
      <div className="patient-page-container pb-16 pt-6">
        <header>
          <h1 className="patient-page-title">Hóa đơn đã thanh toán</h1>
          <p className="patient-page-description mt-2">
            Tra cứu các khoản thanh toán cho phiên khám của bạn.
          </p>
        </header>

        {isLoading && !invoiceList ? (
          <div className="mt-6 space-y-4" aria-label="Đang tải hóa đơn">
            <div className="h-28 animate-pulse rounded-2xl bg-white" />
            <div className="h-52 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : loadError ? (
          <div className="mt-6 rounded-2xl border border-red-100 bg-white p-8 text-center">
            <p role="alert" className="text-sm font-semibold text-red-700">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setLoadError(null);
                setReloadKey((key) => key + 1);
              }}
              className="mt-4 rounded-lg bg-[#0A5A84] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#08486B]"
            >
              Thử lại
            </button>
          </div>
        ) : invoiceList ? (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <article className="rounded-2xl bg-gradient-to-br from-[#174A8F] to-[#0A5A84] p-5 text-white shadow-[0_8px_24px_rgba(10,90,132,0.16)]">
                <p className="text-xs font-semibold text-blue-100">
                  Tổng đã thanh toán ròng
                </p>
                <p className="mt-2 text-2xl font-extrabold">
                  {formatAmount(invoiceList.summary.totalPaid)}
                </p>
                <p className="mt-2 text-xs text-blue-100">
                  {year
                    ? `Theo ngày khám trong năm ${year}`
                    : "Tất cả thời gian"}
                </p>
              </article>
              <article className="rounded-2xl border border-[#DCECF8] bg-white p-5 shadow-[0_6px_24px_rgba(10,90,132,0.06)]">
                <p className="text-xs font-semibold text-slate-500">
                  Số hóa đơn
                </p>
                <p className="mt-2 text-2xl font-extrabold text-[#102B55]">
                  {invoiceList.summary.invoiceCount}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Hóa đơn đã có thanh toán thành công
                </p>
              </article>
            </div>

            <form
              onSubmit={handleSearch}
              className="mt-6 flex flex-col gap-3 rounded-2xl border border-[#DCECF8] bg-white p-4 sm:flex-row"
            >
              <label className="min-w-0 flex-1">
                <span className="sr-only">Tìm hóa đơn</span>
                <input
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Tìm mã hóa đơn, phiên khám, bác sĩ hoặc chuyên khoa"
                  className={INPUT_CLASS}
                />
              </label>
              <label className="sm:w-44">
                <span className="sr-only">Lọc theo năm</span>
                <select
                  value={year}
                  onChange={(event) => {
                    setIsLoading(true);
                    setLoadError(null);
                    setYear(event.target.value);
                    setPage(1);
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Tất cả thời gian</option>
                  {years.map((item) => (
                    <option key={item} value={item}>
                      Năm {item}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="rounded-xl bg-[#0A5A84] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#08486B]"
              >
                Tìm kiếm
              </button>
              {(search || year) && (
                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true);
                    setLoadError(null);
                    setSearchText("");
                    setSearch("");
                    setYear("");
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Xóa lọc
                </button>
              )}
            </form>

            <section className="mt-6 overflow-hidden rounded-2xl border border-[#DCECF8] bg-white shadow-[0_6px_24px_rgba(10,90,132,0.06)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <h2 className="text-base font-extrabold text-[#102B55]">
                  Danh sách hóa đơn
                </h2>
                <span className="text-xs text-slate-500">
                  {invoiceList.pagination.totalItems} kết quả
                </span>
              </div>

              {isLoading ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Đang cập nhật danh sách...
                </p>
              ) : invoiceList.items.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-bold text-slate-700">
                    Chưa có hóa đơn phù hợp
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Hóa đơn sẽ xuất hiện tại đây sau khi thanh toán được ghi
                    nhận.
                  </p>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Hóa đơn</th>
                          <th className="px-5 py-3 font-semibold">
                            Phiên khám
                          </th>
                          <th className="px-5 py-3 font-semibold">
                            Thanh toán
                          </th>
                          <th className="px-5 py-3 text-right font-semibold">
                            Số tiền
                          </th>
                          <th className="px-5 py-3" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invoiceList.items.map((invoice) => (
                          <tr key={invoice.id} className="hover:bg-blue-50/40">
                            <td className="px-5 py-4">
                              <p className="font-bold text-[#0A5A84]">
                                #{invoice.invoiceCode}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {invoice.appointmentAt
                                  ? "Ngày khám: "
                                  : "Ngày lập hóa đơn: "}
                                {formatDate(invoice.appointmentAt ?? invoice.createdAt)}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-800">
                                {invoice.specialtyName ?? "Phiên khám"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {invoice.doctorName ?? "Chưa cập nhật bác sĩ"} ·{" "}
                                {invoice.appointmentCode}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${getPaymentStatusClass(invoice.paymentStatus)}`}
                              >
                                {getPaymentStatusLabel(invoice.paymentStatus)}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-right font-extrabold text-[#102B55]">
                              {formatAmount(invoice.netPaidAmount)}
                            </td>
                            <td className="px-5 py-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOpenInvoice(invoice.id)
                                }
                                className="whitespace-nowrap rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-50"
                              >
                                Xem chi tiết
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <ul className="divide-y divide-slate-100 md:hidden">
                    {invoiceList.items.map((invoice) => (
                      <li key={invoice.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-[#0A5A84]">
                              #{invoice.invoiceCode}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {invoice.appointmentAt
                                ? "Ngày khám: "
                                : "Ngày lập hóa đơn: "}
                              {formatDate(invoice.appointmentAt ?? invoice.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${getPaymentStatusClass(invoice.paymentStatus)}`}
                          >
                            {getPaymentStatusLabel(invoice.paymentStatus)}
                          </span>
                        </div>
                        <p className="mt-3 text-sm font-bold text-slate-800">
                          {invoice.specialtyName ?? "Phiên khám"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {invoice.doctorName ?? "Chưa cập nhật bác sĩ"} ·{" "}
                          {invoice.appointmentCode}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <p className="text-base font-extrabold text-[#102B55]">
                            {formatAmount(invoice.netPaidAmount)}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleOpenInvoice(invoice.id)}
                            className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-50"
                          >
                            Xem chi tiết
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {invoiceList.pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                      <button
                        type="button"
                        disabled={page <= 1 || isLoading}
                        onClick={() => {
                          setIsLoading(true);
                          setPage((currentPage) => currentPage - 1);
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
                      >
                        Trang trước
                      </button>
                      <p className="text-xs text-slate-500">
                        Trang {invoiceList.pagination.currentPage} /{" "}
                        {invoiceList.pagination.totalPages}
                      </p>
                      <button
                        type="button"
                        disabled={
                          page >= invoiceList.pagination.totalPages || isLoading
                        }
                        onClick={() => {
                          setIsLoading(true);
                          setPage((currentPage) => currentPage + 1);
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
                      >
                        Trang sau
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        ) : null}
      </div>

      {isLoadingDetail && (
        <div
          role="status"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4"
        >
          <p className="rounded-xl bg-white px-5 py-4 text-sm font-semibold text-slate-700">
            Đang tải chi tiết hóa đơn...
          </p>
        </div>
      )}
      {detailError && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 z-[80] w-[min(90vw,32rem)] -translate-x-1/2 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700 shadow-xl"
        >
          <div className="flex items-center justify-between gap-4">
            <span>{detailError}</span>
            <button
              type="button"
              onClick={() => setDetailError(null)}
              className="font-bold"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
      {selectedInvoice && (
        <InvoiceDetailsModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
        />
      )}
    </section>
  );
}
