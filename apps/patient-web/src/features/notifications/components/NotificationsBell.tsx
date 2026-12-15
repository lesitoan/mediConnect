"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "@/components/layout/icons";
import { CLINIC_TIME_ZONE } from "@/lib/date/clinicDate";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type PatientNotification,
} from "../services/notificationsService";

const POLL_INTERVAL_MS = 30_000;

function formatNotificationTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CLINIC_TIME_ZONE,
  }).format(new Date(value));
}

function resolveNotificationTarget(notification: PatientNotification): string | null {
  switch (notification.referenceType) {
    case "APPOINTMENT":
    case "SCHEDULE_EXCEPTION":
    case "CARE_SESSION":
      return "/lich-su-lich-hen";
    default:
      return null;
  }
}

export default function NotificationsBell() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<PatientNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const data = await getMyNotifications(1, 20);
      setItems(data.items);
      setUnreadCount(data.unreadCount);
      setError(null);
    } catch (loadError: unknown) {
      if (!isSilent) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không thể tải thông báo.",
        );
      }
    } finally {
      if (!isSilent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    const controller = new AbortController();

    const syncSilent = () => {
      void getMyNotifications(1, 20, controller.signal)
        .then((data) => {
          if (!isCurrent) return;
          setItems(data.items);
          setUnreadCount(data.unreadCount);
          setError(null);
        })
        .catch(() => undefined);
    };

    syncSilent();
    const interval = setInterval(() => {
      if (!document.hidden) {
        syncSilent();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      isCurrent = false;
      controller.abort();
      clearInterval(interval);
    };
  }, []);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications(false);
    }
  };

  const handleSelectNotification = async (notification: PatientNotification) => {
    if (!notification.readAt) {
      try {
        const updated = await markNotificationRead(notification.id);
        setItems((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: updated.readAt ?? new Date().toISOString() }
              : item,
          ),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        // Ignore transient read-mark error so navigation still succeeds
      }
    }

    const target = resolveNotificationTarget(notification);
    setIsOpen(false);
    if (target) {
      router.push(target);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;

    setIsMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((current) =>
        current.map((item) =>
          item.readAt ? item : { ...item, readAt: nowIso },
        ),
      );
      setUnreadCount(0);
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Thông báo"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="relative flex items-center justify-center rounded-full p-1.5 text-[#174A8F] transition hover:bg-blue-50 hover:text-[#0A5A84]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span           className="absolute -right-1.5 -top-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-4 text-white ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Đóng thông báo"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setIsOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Danh sách thông báo"
            className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Thông báo
                </p>
                <p className="text-[11px] text-slate-500">
                  {unreadCount > 0
                    ? `${unreadCount} thông báo chưa đọc`
                    : "Bạn đã đọc tất cả thông báo"}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="text-[11px] font-bold text-[#0A5A84] hover:underline disabled:opacity-50"
                >
                  {isMarkingAll ? "Đang cập nhật..." : "Đọc tất cả"}
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {isLoading && items.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">
                  Đang tải thông báo...
                </p>
              ) : error ? (
                <div className="px-4 py-6 text-center">
                  <p className="text-xs font-semibold text-red-600">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadNotifications(false)}
                    className="mt-2 text-xs font-bold text-[#0A5A84] hover:underline"
                  >
                    Thử lại
                  </button>
                </div>
              ) : items.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  Hiện chưa có thông báo nào.
                </p>
              ) : (
                items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectNotification(item)}
                      className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${isUnread ? "bg-blue-50/50" : "bg-white"
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">
                          {item.title}
                        </p>
                        {isUnread && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#0A5A84]" />
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {item.content}
                      </p>
                      <p className="mt-1.5 text-[10px] font-medium text-slate-400">
                        {formatNotificationTime(item.createdAt)}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
