"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  useGetMyNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from "../services/notificationsApi";
import type { StaffNotification } from "../types/notificationTypes";

const POLLING_INTERVAL_MS = 30_000;

function formatNotificationTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}

function resolveTargetRoute(
  notification: StaffNotification,
  role?: string,
): string | null {
  switch (notification.referenceType) {
    case "APPOINTMENT":
      if (role === "RECEPTIONIST") return "/reception";
      if (role === "DOCTOR") return "/examinations";
      if (role === "ADMIN") return "/exceptions";
      return null;
    case "LEAVE_REQUEST":
      return role === "ADMIN" ? "/schedules/approvals" : "/schedules/calendar";
    case "SCHEDULE_EXCEPTION":
      return role === "ADMIN" ? "/exceptions" : "/schedules/calendar";
    default:
      return null;
  }
}

export function NotificationsPopover({ role }: { role?: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const { data, isFetching, isError, refetch } = useGetMyNotificationsQuery(
    { page: 1, limit: 20 },
    {
      pollingInterval: POLLING_INTERVAL_MS,
      skipPollingIfUnfocused: true,
    },
  );
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      void refetch();
    }
  };

  const handleSelect = async (notification: StaffNotification) => {
    if (!notification.readAt) {
      try {
        await markRead(notification.id).unwrap();
      } catch {
        // Keep navigation responsive if mark-read fails transiently
      }
    }
    const target = resolveTargetRoute(notification, role);
    setIsOpen(false);
    if (target) {
      router.push(target);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;

    setIsMarkingAll(true);
    try {
      await markAllRead().unwrap();
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <div className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleToggle}
        className="relative text-muted hover:text-foreground hover:bg-item-hover"
        aria-label="Thông báo hệ thống"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-4 text-white ring-2 ring-surface">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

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
            aria-label="Thông báo hệ thống"
            className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-app-xl border border-border-strong bg-surface shadow-lg sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-body font-bold text-foreground">Thông báo</p>
                <p className="text-label text-muted">
                  {unreadCount > 0
                    ? `${unreadCount} chưa đọc`
                    : "Đã đọc tất cả thông báo"}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="text-caption font-semibold text-primary hover:underline disabled:opacity-50"
                >
                  {isMarkingAll ? "Đang cập nhật..." : "Đọc tất cả"}
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-border">
              {isFetching && items.length === 0 ? (
                <p className="px-4 py-6 text-center text-caption text-muted">
                  Đang tải thông báo...
                </p>
              ) : isError ? (
                <div className="px-4 py-6 text-center">
                  <p className="text-caption text-destructive">
                    Không thể tải danh sách thông báo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="mt-2 text-caption font-semibold text-primary hover:underline"
                  >
                    Thử lại
                  </button>
                </div>
              ) : items.length === 0 ? (
                <p className="px-4 py-8 text-center text-caption text-muted">
                  Chưa có thông báo nào.
                </p>
              ) : (
                items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelect(item)}
                      className={`block w-full px-4 py-3 text-left transition hover:bg-item-hover ${
                        isUnread ? "bg-primary-light/40" : "bg-surface"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-caption font-bold text-foreground">
                          {item.title}
                        </p>
                        {isUnread && (
                          <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" />
                        )}
                      </div>
                      <p className="mt-1 text-caption leading-relaxed text-muted">
                        {item.content}
                      </p>
                      <p className="mt-1.5 text-label text-muted">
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

