"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listDiagnosticResults } from "../services/diagnosticResultsApi";
import type { DiagnosticOrder } from "../types/diagnosticTypes";

export function useDiagnosticResults() {
  const [orders, setOrders] = useState<DiagnosticOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const refetch = useCallback(async () => {
    const currentRequest = ++requestId.current;
    try {
      const value = await listDiagnosticResults();
      if (currentRequest !== requestId.current) return;
      setOrders(value);
      setError("");
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setError(
        error instanceof Error ? error.message : "Không thể tải hàng chờ CLS.",
      );
    } finally {
      if (currentRequest === requestId.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void refetch();
    }, 0);
    const interval = window.setInterval(() => {
      if (!document.hidden) void refetch();
    }, 10000);
    const handleFocus = () => void refetch();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refetch]);

  return { orders, isLoading, error, refetch };
}
