"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  getConsultationDiagnosticImage,
  type ConsultationLabResult,
  type ConsultationMedicalRecord,
} from "../services/medicalRecordsService";

function ResultImage({
  consultationId,
  image,
}: {
  consultationId: string;
  image: ConsultationLabResult["images"][number];
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    void getConsultationDiagnosticImage(
      consultationId,
      image.id,
      controller.signal,
    )
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setError("");
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Chưa thể tải ảnh kết quả.");
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [consultationId, image.id, attempt]);

  return (
    <figure className="rounded-lg border border-border bg-surface p-3">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Xem ảnh ${image.name}`}
        >
          <Image
            src={url}
            alt={image.name}
            width={640}
            height={480}
            unoptimized
            className="h-auto max-h-72 w-full object-contain"
          />
        </a>
      ) : error ? (
        <div role="alert" className="text-body text-error">
          <p>{error}</p>
          <button
            type="button"
            className="mt-2 font-semibold text-primary underline"
            onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            Thử lại
          </button>
        </div>
      ) : (
        <p role="status" className="text-body text-muted">
          Đang tải ảnh kết quả...
        </p>
      )}
      <figcaption className="mt-2 break-words text-caption text-muted">
        {image.name}
      </figcaption>
    </figure>
  );
}

export function ConsultationLabResults({
  record,
}: {
  record: ConsultationMedicalRecord;
}) {
  const results = record.labResults ?? [];
  return (
    <div className="space-y-4 text-body text-foreground">
      {record.labOrderNotes?.trim() && (
        <div>
          <p className="text-caption font-semibold uppercase text-muted">
            Dịch vụ đã chỉ định
          </p>
          <p className="mt-1 whitespace-pre-wrap">{record.labOrderNotes}</p>
        </div>
      )}
      {results.length ? (
        results.map((result, index) => (
          <section
            key={`${result.service}-${index}`}
            className="rounded-lg border border-border bg-background p-4"
          >
            <h4 className="font-semibold">{result.service}</h4>
            {result.result && (
              <p className="mt-2 whitespace-pre-wrap">{result.result}</p>
            )}
            {!!result.images.length && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {result.images.map((image) => (
                  <ResultImage
                    key={`${record.id}-${image.id}`}
                    consultationId={record.id}
                    image={image}
                  />
                ))}
              </div>
            )}
          </section>
        ))
      ) : record.labResultNotes?.trim() ? (
        <div>
          <p className="text-caption font-semibold uppercase text-muted">
            Kết quả cận lâm sàng
          </p>
          <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-background p-4">
            {record.labResultNotes}
          </p>
        </div>
      ) : (
        <p className="text-muted">Chưa có kết quả cận lâm sàng đã trả.</p>
      )}
    </div>
  );
}
