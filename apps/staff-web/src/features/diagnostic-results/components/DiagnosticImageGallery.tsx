"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useModal } from "@/hooks/useModal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import type { DiagnosticImage } from "../types/diagnosticTypes";
import { getDiagnosticResultImage } from "../services/diagnosticResultsApi";

export function DiagnosticImageGallery({
  images,
  careSessionId,
  onRemove,
  disabled = false,
}: {
  images: readonly DiagnosticImage[];
  careSessionId?: string;
  onRemove?: (id: string) => void | Promise<void>;
  disabled?: boolean;
}) {
  const preview = useModal<string>();
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const cache = urlCacheRef.current;
    const activeKeys = new Set<string>();
    const missing: Array<{ key: string; fileId: string; orderRef: string }> =
      [];

    for (const image of images) {
      if (image.url || !image.orderRef || !careSessionId) continue;
      const fileId = image.fileId ?? image.id;
      const key = `${careSessionId}::${image.orderRef}::${fileId}`;
      activeKeys.add(key);
      if (!cache.has(key))
        missing.push({ key, fileId, orderRef: image.orderRef });
    }

    let removed = false;
    for (const [key, url] of cache.entries()) {
      if (!activeKeys.has(key)) {
        URL.revokeObjectURL(url);
        cache.delete(key);
        removed = true;
      }
    }

    if (!missing.length) {
      if (removed) {
        queueMicrotask(() => {
          if (isCurrent) setResolvedUrls(Object.fromEntries(cache));
        });
      }
      return () => {
        isCurrent = false;
      };
    }

    let cancelled = false;
    void (async () => {
      setIsLoading(true);
      setError("");
      try {
        await Promise.all(
          missing.map(async ({ key, fileId, orderRef }) => {
            const blob = await getDiagnosticResultImage(
              careSessionId!,
              orderRef,
              fileId,
            );
            const url = URL.createObjectURL(blob);
            if (cancelled) {
              URL.revokeObjectURL(url);
              return;
            }
            const previous = cache.get(key);
            if (previous) URL.revokeObjectURL(previous);
            cache.set(key, url);
          }),
        );
        if (isCurrent) setResolvedUrls(Object.fromEntries(cache));
      } catch (err: unknown) {
        if (isCurrent)
          setError(
            err instanceof Error ? err.message : "Không thể tải ảnh kết quả.",
          );
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    })();

    return () => {
      isCurrent = false;
      cancelled = true;
    };
  }, [images, careSessionId]);

  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      for (const url of cache.values()) URL.revokeObjectURL(url);
      cache.clear();
    };
  }, []);

  const loadedImages = images.map((image) => {
    if (image.url || !image.orderRef || !careSessionId) return image;
    const key = `${careSessionId}::${image.orderRef}::${image.fileId ?? image.id}`;
    return { ...image, url: resolvedUrls[key] };
  });
  const previewImage = loadedImages.find((image) => image.id === preview.data);

  return (
    <>
      {isLoading && (
        <p role="status" className="text-caption text-muted">
          Đang tải ảnh kết quả...
        </p>
      )}
      {error && (
        <p role="alert" className="text-caption text-error">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {loadedImages.map((image) => (
          <div
            key={image.id}
            className="min-w-0 rounded-app-lg border border-border bg-surface p-2"
          >
            <button
              type="button"
              className="block w-full rounded-app-md focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={"Xem ảnh " + image.name}
              onClick={() => preview.open(image.id)}
              disabled={!image.url}
            >
              {image.url && (
                <Image
                  unoptimized
                  src={image.url}
                  width={240}
                  height={160}
                  alt={image.name}
                  className="aspect-video w-full rounded-app-md bg-background object-contain"
                />
              )}
            </button>
            <p
              className="mt-2 truncate text-caption text-muted"
              title={image.name}
            >
              {image.name}
            </p>
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={disabled}
                className="mt-1 text-error"
                aria-label={"Xóa ảnh " + image.name}
                onClick={() => onRemove(image.id)}
              >
                Bỏ ảnh
              </Button>
            )}
          </div>
        ))}
      </div>
      <Dialog
        open={preview.isOpen}
        onOpenChange={(open) => {
          if (!open) preview.close();
        }}
      >
        <DialogContent className="max-h-full max-w-5xl overflow-y-auto p-0">
          <DialogHeader>
            <DialogTitle>Ảnh kết quả</DialogTitle>
            <DialogDescription>{previewImage?.name}</DialogDescription>
          </DialogHeader>
          {previewImage?.url && (
            <Image
              unoptimized
              src={previewImage.url}
              width={1200}
              height={900}
              alt={previewImage.name}
              className="h-auto w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
