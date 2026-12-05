"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { QUEUE_ACTION_LABELS, QUEUE_ERROR_MESSAGES } from "../../constants";
import {
  callQueueSession,
  completeQueueSession,
  restoreQueueSession,
  skipQueueSession,
  startQueueSession,
} from "../../services/queuesService";
import type {
  QueueAction,
  QueueActionResponse,
  QueueItem,
} from "../../types/queueTypes";
import { getQueueErrorMessage } from "../../utils";

interface QueueActionModalProps {
  item: QueueItem;
  action: QueueAction;
  secondsToSkip?: number;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onSuccess: (response: QueueActionResponse) => void;
  onStart?: (item: QueueItem) => Promise<QueueActionResponse>;
}

const ACTION_REQUESTS = {
  CALL: callQueueSession,
  START: startQueueSession,
  COMPLETE: completeQueueSession,
  SKIP: skipQueueSession,
  RESTORE: restoreQueueSession,
};

export function QueueActionModal({
  item,
  action,
  secondsToSkip,
  onClose,
  onRefresh,
  onSuccess,
  onStart,
}: QueueActionModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSkipBlocked =
    secondsToSkip !== undefined
      ? !item.canAct ||
      secondsToSkip > 0 ||
      (!item.canSkip && item.skipAllowedInSeconds === 0)
      : !item.canSkip;
  const isActionDisabled =
    (action === "CALL" && !item.canCall) ||
    (action === "START" && !item.canStart) ||
    (action === "COMPLETE" && !item.canComplete) ||
    (action === "SKIP" && isSkipBlocked) ||
    (action === "RESTORE" && !item.canRestore);

  const handleConfirm = async () => {
    if (submitRef.current || isActionDisabled) return;
    submitRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const response = action === "START" && onStart
        ? await onStart(item)
        : await ACTION_REQUESTS[action](item.careSessionId);
      toast.success(`${QUEUE_ACTION_LABELS[action]} thành công`);
      onSuccess(response);
      onClose();
    } catch (error) {
      const message = getQueueErrorMessage(
        error,
        QUEUE_ERROR_MESSAGES.ACTION_FAILED,
      );
      setErrorMessage(message);
      toast.error(message);
      void onRefresh();
    } finally {
      submitRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => !isOpen && !isSubmitting && onClose()}
      disablePointerDismissal={isSubmitting}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader className="flex-row items-center justify-between gap-4 bg-surface py-4">
          <DialogTitle>{QUEUE_ACTION_LABELS[action]}</DialogTitle>
          <Button
            type="button"
            variant="ghost"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Đóng
          </Button>
        </DialogHeader>
        <div className="space-y-4 p-6">
          <div>
            <h3 className="text-heading font-bold text-foreground">
              {item.patientName}
            </h3>
            <p className="mt-1 text-caption text-muted">
              {item.patientCode} · STT {item.queueDisplayNumber ?? "—"}
            </p>
          </div>
          {action === "SKIP" && (
            <p className="text-body font-medium">
              Lần bỏ qua thứ {item.nextSkipCount}.{" "}
              {item.nextSkipCount >= 3
                ? "Lượt sẽ chuyển sang Vắng mặt."
                : "Lượt sẽ được gọi ngay khi bác sĩ khám xong bệnh nhân hiện tại."}
            </p>
          )}
          {action === "CALL" && (
            <p className="text-body text-muted">
              {item.room
                ? `Phòng khám ${item.room}`
                : "Xác nhận gọi bệnh nhân này vào khám."}
            </p>
          )}
          {action === "RESTORE" && (
            <p className="text-body text-muted">
              Lượt sẽ về trạng thái chờ và mất quyền ưu tiên bỏ qua. Số lần bỏ
              qua được giữ nguyên.
            </p>
          )}
          {isActionDisabled && (
            <p role="alert" className="text-caption text-danger">
              {action === "CALL"
                ? item.cannotCallReason
                : action === "START"
                  ? item.cannotStartReason
                  : action === "COMPLETE"
                    ? item.cannotCompleteReason
                    : action === "SKIP"
                      ? secondsToSkip && secondsToSkip > 0
                        ? `Bệnh nhân vừa được gọi, còn ${secondsToSkip} giây nữa mới được bỏ qua.`
                        : item.cannotSkipReason
                      : item.cannotRestoreReason}
            </p>
          )}
          {errorMessage && (
            <p role="alert" className="text-caption text-danger">
              {errorMessage}
            </p>
          )}
          <DialogDescription>
            Kiểm tra thông tin bệnh nhân trước khi xác nhận thao tác.
          </DialogDescription>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || isActionDisabled}
            onClick={handleConfirm}
          >
            {isSubmitting ? "Đang xử lý..." : "Xác nhận"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
