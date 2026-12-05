"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  Stethoscope,
  User,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/Badge";
import {
  checkInReceptionAppointment,
  getReceptionAppointment,
  getReceptionError,
} from "../services/receptionService";
import type {
  PatientAppointment,
  ReceptionAppointmentDetail,
} from "../types/receptionTypes";

interface CheckInModalProps {
  appointment: PatientAppointment | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (appointment: ReceptionAppointmentDetail) => void;
  onRefetch: () => Promise<void>;
}

export function CheckInModal({
  appointment,
  isOpen,
  onClose,
  onSuccess,
  onRefetch,
}: CheckInModalProps) {
  const [detail, setDetail] = useState<ReceptionAppointmentDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadError, setIsLoadError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onRefetchRef = useRef(onRefetch);

  useEffect(() => {
    onRefetchRef.current = onRefetch;
  }, [onRefetch]);

  useEffect(() => {
    if (!isOpen || !appointment) return;
    let isMounted = true;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setIsLoadError(false);
      setErrorMessage(null);
      void getReceptionAppointment(appointment.id).then(
        (response) => {
          if (isMounted) setDetail(response);
        },
        (error: unknown) => {
          if (!isMounted) return;
          setIsLoadError(true);
          const normalizedError = getReceptionError(error);
          if (normalizedError.status === 404) {
            setErrorMessage(
              "Lịch hẹn không còn khả dụng để check-in (đã quá thời hạn 15 phút hoặc đã bị hủy). Vui lòng đóng và tải lại danh sách.",
            );
            void onRefetchRef.current();
            return;
          }
          setErrorMessage(normalizedError.message);
        },
      ).finally(() => {
        if (isMounted) setIsLoading(false);
      });
    }, 0);
    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [appointment, isOpen]);

  if (!appointment) return null;
  const currentAppointment =
    detail?.id === appointment.id ? detail : appointment;
  const isLate = currentAppointment.status === "LATE";
  const isNoShow = currentAppointment.status === "NO_SHOW";
  const isAlreadyCheckedIn = currentAppointment.status === "CHECKED_IN";
  const canConfirmCheckIn =
    !isSubmitting && !isLoadError && !isNoShow && !isAlreadyCheckedIn;

  const handleConfirm = async () => {
    if (!canConfirmCheckIn) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await checkInReceptionAppointment(appointment.id);
      onSuccess(response);
    } catch (error) {
      const normalizedError = getReceptionError(error);
      const isPendingResolution =
        normalizedError.message === "Appointment is pending resolution";
      const isAlreadyCheckedInOrQueueConflict =
        normalizedError.message === "Appointment is already checked in" ||
        normalizedError.message.startsWith("Queue number is already in use") ||
        normalizedError.message.startsWith("Check-in conflict");
      setErrorMessage(
        isPendingResolution
          ? "Lịch hẹn đang chờ xử lý và chưa thể check-in."
          : isAlreadyCheckedInOrQueueConflict
            ? "Lịch hẹn đã được check-in hoặc STT vừa bị cấp, vui lòng tải lại."
            : normalizedError.message,
      );
      if (normalizedError.status === 409) await onRefetch();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[560px] p-0">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b border-border p-5 pb-4">
          <div className="flex size-9 items-center justify-center rounded-app-lg bg-primary-light text-primary">
            <CheckCircle2 className="size-5" />
          </div>
          <div className="flex-1">
            <DialogTitle>Xác nhận Check-in bệnh nhân</DialogTitle>
            <DialogDescription className="text-caption text-muted">
              Xác nhận bệnh nhân đã có mặt tại quầy để xếp vào hàng chờ.
            </DialogDescription>
          </div>
        </DialogHeader>
        {isLoading ? (
          <div className="p-8 text-center text-muted">Đang tải thông tin...</div>
        ) : (
          <>
            <div className="space-y-4 px-6 py-4">
              <div className="rounded-app-xl border border-border bg-background p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <User className="size-4 text-primary" />
                    <div>
                      <div className="text-body font-bold text-foreground">
                        {currentAppointment.patientName}
                      </div>
                      <div className="text-caption font-mono text-muted">
                        Mã BN: {currentAppointment.patientCode} • SĐT:{" "}
                        {currentAppointment.patientPhone}
                      </div>
                    </div>
                  </div>
                  {isNoShow ? (
                    <Badge
                      variant="warning"
                      shape="pill"
                      className="bg-error-bg text-error"
                    >
                      Quá hạn check-in
                    </Badge>
                  ) : isLate ? (
                    <Badge
                      variant="warning"
                      shape="pill"
                      className="bg-error-bg text-error"
                    >
                      Trễ hẹn
                    </Badge>
                  ) : isAlreadyCheckedIn ? (
                    <Badge variant="success" shape="pill">
                      Đã check-in
                    </Badge>
                  ) : (
                    <Badge variant="brand" shape="pill">
                      Chờ check-in
                    </Badge>
                  )}
                </div>
              </div>
              <div className="space-y-2.5 rounded-app-xl border border-border bg-surface p-3.5 text-caption">
                <div className="flex items-center justify-between border-b border-border/60 py-1">
                  <span className="flex items-center gap-1.5 text-muted">
                    <Stethoscope className="size-3.5 text-primary" />
                    Bác sĩ phụ trách
                  </span>
                  <span className="font-bold text-foreground">
                    {currentAppointment.doctorTitle}{" "}
                    {currentAppointment.doctorName}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-border/60 py-1">
                  <span className="flex items-center gap-1.5 text-muted">
                    <MapPin className="size-3.5 text-primary" />
                    Phòng khám & Chuyên khoa
                  </span>
                  <span className="font-semibold text-foreground">
                    {currentAppointment.room} • {currentAppointment.specialtyName}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-border/60 py-1">
                  <span className="flex items-center gap-1.5 text-muted">
                    <Clock className="size-3.5 text-primary" />
                    Khung giờ hẹn khám
                  </span>
                  <span className="font-bold tabular-nums text-foreground">
                    {currentAppointment.time}
                  </span>
                </div>
                <div className="flex items-start justify-between py-1">
                  <span className="text-muted">Lý do khám</span>
                  <span className="max-w-[280px] text-right font-medium text-foreground">
                    {currentAppointment.reason || "Không có"}
                  </span>
                </div>
              </div>
              {errorMessage && (
                <div className="flex items-start gap-2 rounded-app-lg border border-error/30 bg-error-bg p-3 text-caption text-error">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}
              {isNoShow && !errorMessage && (
                <div className="rounded-app-lg border border-error/30 bg-error-bg p-3 text-caption text-error">
                  Lịch hẹn đã quá thời hạn check-in 15 phút và bị bỏ qua, không
                  thể check-in lại. Vui lòng tạo lịch khám mới cho bệnh nhân.
                </div>
              )}
              {isLate && !errorMessage && (
                <div className="text-caption text-error">
                  Lịch hẹn đã quá giờ hẹn (trong thời hạn check-in 15 phút). Vẫn
                  có thể check-in.
                </div>
              )}
            </div>
            <DialogFooter className="gap-2 border-t border-border bg-secondary/20 p-4">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Hủy bỏ
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={!canConfirmCheckIn}
                onClick={() => void handleConfirm()}
              >
                <CheckCircle2 className="size-4" />
                {isSubmitting ? "Đang xử lý..." : "Xác nhận Check-in"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
