"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/Popover";
import { axiosClient } from "@/lib/api/axiosClient";
import { getNotificationPath } from "../notificationRoutes";

interface Notification {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  readAt: string | null;
  referenceType?: string | null;
}
interface NotificationsResponse {
  data: { items: Notification[]; unreadCount: number };
  pagination: { totalItems: number };
}
const PAGE_SIZE = 10;

export function NotificationsMenu({ role }: { role: string }) {
  const router = useRouter();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<NotificationsResponse>();
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isOpen = useRef(false);
  const isPending = useRef(false);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async (targetPage = 1) => {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted || isPending.current) return;
    isPending.current = true;
    setIsLoading(true);
    try {
      const { data } = await axiosClient.get<NotificationsResponse>(
        `/me/notifications?page=${targetPage}&limit=${PAGE_SIZE}`,
        { signal },
      );
      if (signal.aborted) return;
      setResult((previous) => {
        if (targetPage === 1 || !previous) return data;
        const ids = new Set(previous.data.items.map((item) => item.id));
        return {
          ...data,
          data: {
            ...data.data,
            items: [
              ...previous.data.items,
              ...data.data.items.filter((item) => !ids.has(item.id)),
            ],
          },
        };
      });
      setPage(targetPage);
      setError("");
    } catch {
      if (!signal.aborted)
        setError("Chưa thể tải thông báo. Vui lòng thử lại.");
    } finally {
      isPending.current = false;
      if (!signal.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const abortController = new AbortController();
    controller.current = abortController;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      // Keep an open list stable; only the load-more button requests later pages.
      if (!document.hidden && !isOpen.current) await load();
      if (!abortController.signal.aborted)
        timer = setTimeout(() => void refresh(), 15_000);
    };
    timer = setTimeout(() => void refresh(), 0);
    return () => {
      abortController.abort();
      clearTimeout(timer);
    };
  }, [load]);

  async function markRead(id: string) {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted || isPending.current) return false;
    isPending.current = true;
    setIsSaving(true);
    try {
      const { data } = await axiosClient.post<{ data: Notification }>(
        `/me/notifications/${id}/read`,
        undefined,
        { signal },
      );
      if (signal.aborted) return false;
      setResult((previous) => {
        if (!previous) return previous;
        const wasUnread = previous.data.items.some(
          (item) => item.id === id && !item.readAt,
        );
        return {
          ...previous,
          data: {
            ...previous.data,
            unreadCount: Math.max(
              0,
              previous.data.unreadCount - Number(wasUnread),
            ),
            items: previous.data.items.map((item) =>
              item.id === id ? { ...item, readAt: data.data.readAt } : item,
            ),
          },
        };
      });
      setError("");
      return true;
    } catch {
      if (!signal.aborted)
        setError("Chưa thể đánh dấu đã đọc. Vui lòng thử lại.");
      return false;
    } finally {
      isPending.current = false;
      if (!signal.aborted) setIsSaving(false);
    }
  }

  async function markAllRead() {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted || isPending.current || unreadCount === 0) {
      return;
    }
    isPending.current = true;
    setIsSaving(true);
    try {
      await axiosClient.post("/me/notifications/read-all", undefined, {
        signal,
      });
      if (signal.aborted) return;
      const nowIso = new Date().toISOString();
      setResult((previous) =>
        previous
          ? {
              ...previous,
              data: {
                ...previous.data,
                unreadCount: 0,
                items: previous.data.items.map((item) =>
                  item.readAt ? item : { ...item, readAt: nowIso },
                ),
              },
            }
          : previous,
      );
      setError("");
    } catch {
      if (!signal.aborted) {
        setError("Chưa thể đánh dấu đã đọc tất cả. Vui lòng thử lại.");
      }
    } finally {
      isPending.current = false;
      if (!signal.aborted) setIsSaving(false);
    }
  }

  const unreadCount = result?.data.unreadCount ?? 0;
  const hasMore = !!result && result.pagination.totalItems > page * PAGE_SIZE;
  return (
    <Popover
      open={isPopoverOpen}
      onOpenChange={(open) => {
        setIsPopoverOpen(open);
        isOpen.current = open;
        if (open) void load();
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label={`Thông báo, ${unreadCount} chưa đọc`}
            className="relative size-10 shrink-0 text-muted hover:text-foreground"
          />
        }
      >
        <Bell aria-hidden="true" className="size-5" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-error text-label font-semibold tabular-nums text-primary-foreground ring-2 ring-surface"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        aria-label="Thông báo của tôi"
        className="flex h-96 max-h-dvh w-80 max-w-screen flex-col overflow-hidden rounded-app-xl border-border bg-surface p-0 text-body shadow-popover"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
          <h2 className="text-base font-semibold">Thông báo</h2>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Button
                variant="link"
                type="button"
                disabled={isLoading || isSaving}
                onClick={() => void markAllRead()}
              >
                Đọc tất cả
              </Button>
            )}
            <Button
              variant="link"
              type="button"
              disabled={isLoading || isSaving}
              onClick={() => void load()}
            >
              Tải lại
            </Button>
          </div>
        </div>
        <div
          className="min-h-0 flex-1 overflow-y-auto px-4"
          aria-busy={isLoading}
        >
          {error && (
            <p role="alert" className="py-3 text-error">
              {error}
            </p>
          )}
          {!result && !error && (
            <p role="status" className="py-4 text-muted">
              Đang tải thông báo...
            </p>
          )}
          {result?.data.items.length === 0 && (
            <p className="py-4 text-muted">Chưa có thông báo.</p>
          )}
          <ul className="divide-y divide-border">
            {result?.data.items.map((item) => (
              <li key={item.id} className="py-3">
                <p className={item.readAt ? "font-medium" : "font-bold"}>
                  {item.title}
                </p>
                <p className="mt-1 text-muted">{item.content}</p>
                <time
                  dateTime={item.createdAt}
                  className="text-caption text-muted"
                >
                  {new Date(item.createdAt).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </time>
                {getNotificationPath(item.referenceType, role) && (
                  <Button
                    variant="link"
                    type="button"
                    disabled={isSaving || isLoading}
                    className="mt-1 block px-0"
                    onClick={async () => {
                      const path = getNotificationPath(
                        item.referenceType,
                        role,
                      );
                      if (!path || (!item.readAt && !(await markRead(item.id))))
                        return;
                      isOpen.current = false;
                      setIsPopoverOpen(false);
                      router.push(path);
                    }}
                  >
                    Mở trang liên quan
                  </Button>
                )}
                {!item.readAt && (
                  <Button
                    variant="link"
                    type="button"
                    disabled={isSaving || isLoading}
                    onClick={() => void markRead(item.id)}
                    className="mt-1 block px-0"
                  >
                    Đánh dấu đã đọc
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex h-12 shrink-0 items-center justify-center border-t border-border px-4">
          <Button
            variant="link"
            type="button"
            disabled={!hasMore || isLoading || isSaving}
            onClick={() => void load(page + 1)}
          >
            {isLoading
              ? "Đang tải..."
              : hasMore || !result
                ? "Xem thêm"
                : "Đã xem hết"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
