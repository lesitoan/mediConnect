"use client";

import { useRef, useState, type RefObject } from "react";
import { Download } from "@/components/layout/icons";
import { downloadInvoicePng } from "../downloadInvoicePng";

type InvoiceDownloadButtonProps = {
  invoiceRef: RefObject<HTMLDivElement | null>;
  invoiceCode: string;
  className: string;
};

export default function InvoiceDownloadButton({
  invoiceRef,
  invoiceCode,
  className,
}: InvoiceDownloadButtonProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const isDownloadingRef = useRef(false);

  const handleDownload = async () => {
    if (!invoiceRef.current || isDownloadingRef.current) return;
    isDownloadingRef.current = true;
    setIsDownloading(true);
    setErrorMessage("");
    try {
      await downloadInvoicePng(invoiceRef.current, invoiceCode);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải hóa đơn thành ảnh. Vui lòng thử lại.",
      );
    } finally {
      isDownloadingRef.current = false;
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
        disabled={isDownloading}
        aria-busy={isDownloading}
        onClick={() => void handleDownload()}
      >
        <Download className="h-4 w-4" />
        {isDownloading ? "Đang tạo ảnh..." : "Tải hóa đơn"}
      </button>
      {errorMessage ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
