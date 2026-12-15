"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useForm, useWatch } from "react-hook-form";
import { ClipboardPlus, PlusCircle, List, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Card } from "@/components/ui/Card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/Table";
import type { Examination, PrescriptionItem } from "../types/examinationTypes";
import { getPrescriptionOptions } from "../services/examinationsService";
import {
  calculatePrescriptionQuantity,
  PRESCRIPTION_FREQUENCIES,
} from "../prescriptionHelpers";

interface Props {
  item: Examination;
  onUpdate: (changes: Partial<Examination>) => Promise<Examination>;
  onBack: () => void;
}

type PrescriptionFormValues = Omit<
  PrescriptionItem,
  "id" | "days" | "quantity"
> & { days: string; quantity: string };
const EMPTY_DRUG = {
  name: "",
  strength: "",
  dose: "",
  route: "",
  frequency: "",
  days: "",
  quantity: "",
  instructions: "",
};

export function ExaminationPrescription({ item, onUpdate, onBack }: Props) {
  const isReadOnly = item.status !== "IN_PROGRESS" || item.isLocked === true;
  const [rows, setRows] = useState<PrescriptionItem[]>(
    item.prescriptionItems ?? [],
  );
  const [hasLocalChanges, setHasLocalChanges] = useState(false);
  const [baseVersion, setBaseVersion] = useState(item.updatedAt);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [options, setOptions] = useState<
    Pick<PrescriptionItem, "name" | "strength" | "route">[]
  >([]);
  const [optionsError, setOptionsError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    getPrescriptionOptions(controller.signal)
      .then(setOptions)
      .catch(() => {
        if (!controller.signal.aborted)
          setOptionsError(
            "Chưa tải được thuốc đã kê. Bạn vẫn có thể nhập thuốc bên dưới.",
          );
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (hasLocalChanges) return;
    const timer = window.setTimeout(() => {
      setRows(item.prescriptionItems ?? []);
      setBaseVersion(item.updatedAt);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hasLocalChanges, item.updatedAt, item.prescriptionItems]);
  const [isSaving, setIsSaving] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isDirty },
  } = useForm<PrescriptionFormValues>({ defaultValues: EMPTY_DRUG });
  const [dose, frequency, days] = useWatch({
    control,
    name: ["dose", "frequency", "days"],
  });
  const quantity = calculatePrescriptionQuantity(
    dose ?? "",
    frequency ?? "",
    Number(days),
  );
  const disabled = isReadOnly || isSaving;
  const back = () => {
    if (
      (!hasLocalChanges && !isDirty) ||
      window.confirm(
        "Đơn thuốc có thay đổi chưa lưu. Bạn muốn rời trang và bỏ các thay đổi này?",
      )
    )
      onBack();
  };

  const add = (values: PrescriptionFormValues) => {
    const row = {
      ...values,
      days: Number(values.days),
      quantity: Number(values.quantity),
      id: editingId ?? crypto.randomUUID(),
      name: values.name.trim(),
    };
    setRows((previous) =>
      editingId
        ? previous.map((value) => (value.id === editingId ? row : value))
        : [...previous, row],
    );
    setEditingId(null);
    reset(EMPTY_DRUG);
  };

  return (
    <div className="space-y-4">
      <Card className="flex items-center gap-3 p-4 shadow-none">
        <div className="rounded-app-lg bg-primary-light p-3 text-primary">
          <ClipboardPlus className="size-6" />
        </div>
        <div className="flex-1">
          <h2 className="text-heading font-bold">Kê đơn thuốc</h2>
          <p className="mt-1 text-caption text-muted">
            Đơn thuốc của phiên khám hiện tại. Kiểm tra dị ứng:{" "}
            {item.allergy || "Chưa ghi nhận"}.
          </p>
        </div>
        <span
          role="status"
          className="rounded-full bg-primary-light px-2 py-1 text-label text-primary"
        >
          {hasLocalChanges || isDirty
            ? "Có thay đổi chưa lưu"
            : "Theo dữ liệu đã lưu"}
        </span>
      </Card>
      <Card className="p-5 shadow-none">
        <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-body font-bold">
          <PlusCircle className="size-4 text-primary" />
          {editingId ? "Sửa thuốc trong đơn" : "Thêm thuốc vào đơn"}
        </h3>
        <label
          htmlFor="recent-medicine"
          className="mb-2 block text-caption font-semibold"
        >
          Chọn nhanh thuốc đã kê gần đây
        </label>
        <Select
          id="recent-medicine"
          value=""
          disabled={disabled || !options.length}
          onChange={(event) => {
            const option = options[Number(event.target.value)];
            if (!option) return;
            setHasLocalChanges(true);
            reset(EMPTY_DRUG);
            setValue("name", option.name, { shouldDirty: true });
            setValue("strength", option.strength, { shouldDirty: true });
            setValue("route", option.route, { shouldDirty: true });
          }}
        >
          <option value="">
            {options.length
              ? "Chọn tên thuốc và hàm lượng"
              : "Chưa có thuốc từ đơn đã hoàn tất"}
          </option>
          {options.map((option, index) => (
            <option key={`${option.name}-${option.strength}`} value={index}>
              {option.name} · {option.strength}
            </option>
          ))}
        </Select>
        <p role="status" className="my-2 text-caption text-muted">
          {optionsError ||
            "Chỉ điền tên, hàm lượng và đường dùng từ đơn của bạn. Bác sĩ quyết định liều cho bệnh nhân hiện tại."}
        </p>
        <form
          onChange={() => setHasLocalChanges(true)}
          onSubmit={handleSubmit((values) => {
            setHasLocalChanges(true);
            add(values);
          })}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="drug-name"
              className="mb-2 block text-caption font-semibold"
            >
              Tên thuốc / Hoạt chất <span className="text-error-text">*</span>
            </label>
            <Input
              id="drug-name"
              disabled={disabled}
              {...register("name", {
                required: "Vui lòng nhập tên thuốc.",
                validate: (value) =>
                  !!value.trim() || "Vui lòng nhập tên thuốc.",
              })}
              placeholder="Tìm hoặc nhập tên thuốc..."
              required
              maxLength={150}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "drug-name-error" : undefined}
            />
            {errors.name && (
              <p
                id="drug-name-error"
                role="alert"
                className="mt-1 text-caption text-error-text"
              >
                {errors.name.message}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              [
                {
                  name: "strength",
                  label: "Hàm lượng / Dạng thuốc",
                  type: "text",
                },
                { name: "dose", label: "Liều mỗi lần", type: "text" },
                { name: "route", label: "Đường dùng", type: "text" },
                { name: "frequency", label: "Tần suất sử dụng", type: "text" },
                { name: "days", label: "Số ngày", type: "number" },
                { name: "quantity", label: "Số lượng kê", type: "number" },
              ] as const
            ).map((field) => (
              <div key={field.name}>
                <label
                  htmlFor={`drug-${field.name}`}
                  className="mb-2 block text-caption font-semibold"
                >
                  {field.label}
                </label>
                <Input
                  id={`drug-${field.name}`}
                  disabled={disabled}
                  list={`suggestions-${field.name}`}
                  {...register(field.name, {
                    required: "Vui lòng nhập thông tin thuốc.",
                    validate: (value) =>
                      field.type === "number"
                        ? Number.isInteger(Number(value)) ||
                          "Vui lòng nhập số nguyên."
                        : !!value.trim() || "Thông tin không được để trống.",
                    ...(field.type === "number" ? { min: 1, max: 10000 } : {}),
                  })}
                  type={field.type}
                  placeholder="Nhập hoặc chọn"
                  min={field.type === "number" ? 1 : undefined}
                  max={field.type === "number" ? 10000 : undefined}
                  step={field.type === "number" ? 1 : undefined}
                  maxLength={150}
                  required
                  aria-invalid={!!errors[field.name]}
                  aria-describedby={
                    errors[field.name] ? `drug-${field.name}-error` : undefined
                  }
                />
                {errors[field.name] && (
                  <p
                    id={`drug-${field.name}-error`}
                    role="alert"
                    className="mt-1 text-caption text-error-text"
                  >
                    {errors[field.name]?.message ||
                      "Nhập số nguyên từ 1 đến 10000."}
                  </p>
                )}
              </div>
            ))}
          </div>
          <datalist id="suggestions-dose">
            {["0,5 viên", "1 viên", "2 viên", "1 gói"].map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <datalist id="suggestions-route">
            {["Uống", "Bôi ngoài da", "Nhỏ mắt", "Nhỏ mũi", "Hít"].map(
              (value) => (
                <option key={value} value={value} />
              ),
            )}
          </datalist>
          <datalist id="suggestions-frequency">
            {[...PRESCRIPTION_FREQUENCIES, "Khi cần"].map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || quantity === null}
              onClick={() => {
                if (quantity !== null)
                  setValue("quantity", String(quantity), {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
              }}
            >
              Điền số lượng{quantity === null ? "" : `: ${quantity}`}
            </Button>
            <p className="text-caption text-muted">
              Tính từ liều (viên/gói) × số lần/ngày × số ngày. Trường hợp khác
              nhập số lượng thủ công.
            </p>
          </div>
          <div>
            <label
              htmlFor="drug-instructions"
              className="mb-2 block text-caption font-semibold"
            >
              Hướng dẫn sử dụng
            </label>
            <Textarea
              disabled={disabled}
              id="drug-instructions"
              {...register("instructions")}
              rows={2}
              maxLength={1000}
              placeholder="Nhập hướng dẫn dùng thuốc..."
            />
          </div>
          <div className="flex justify-end">
            {editingId && (
              <Button
                type="button"
                variant="ghost"
                disabled={disabled}
                onClick={() => {
                  setEditingId(null);
                  reset(EMPTY_DRUG);
                }}
              >
                Hủy sửa
              </Button>
            )}
            <Button
              type="submit"
              disabled={disabled || (!editingId && rows.length >= 50)}
            >
              <Plus className="size-4" />
              {editingId ? "Cập nhật dòng thuốc" : "Thêm thuốc"}
            </Button>
          </div>
        </form>
      </Card>
      <Card className="p-4 shadow-none">
        <h3 className="mb-3 flex items-center gap-2 border-b border-border pb-3 text-body font-bold">
          <List className="size-4 text-primary" />
          Danh sách thuốc đã kê{" "}
          <span className="rounded-full bg-secondary px-2 py-1 text-label text-muted">
            {rows.length} mục
          </span>
        </h3>
        <Table>
          <TableHeader>
            <TableRow>
              {[
                "STT",
                "Tên thuốc / Hàm lượng",
                "Liều & Đường dùng",
                "Tần suất",
                "Thời gian",
                "Số lượng",
                "Thao tác",
              ].map((label) => (
                <TableHead key={label} className="bg-primary-light text-label">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={row.id}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>
                  <p className="font-semibold">{row.name}</p>
                  <p className="text-caption text-muted">{row.strength}</p>
                </TableCell>
                <TableCell>
                  {row.dose} · {row.route}
                </TableCell>
                <TableCell>{row.frequency}</TableCell>
                <TableCell>{row.days} ngày</TableCell>
                <TableCell>{row.quantity}</TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={disabled}
                    onClick={() => {
                      if (
                        isDirty &&
                        !window.confirm(
                          "Bỏ thông tin thuốc đang nhập để sửa dòng đã chọn?",
                        )
                      )
                        return;
                      setHasLocalChanges(true);
                      setEditingId(row.id);
                      reset({
                        ...row,
                        days: String(row.days),
                        quantity: String(row.quantity),
                      });
                      document.getElementById("drug-name")?.focus();
                    }}
                  >
                    Sửa
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled}
                    aria-label={`Xóa thuốc ${row.name}`}
                    onClick={() => {
                      setHasLocalChanges(true);
                      setRows(rows.filter((value) => value.id !== row.id));
                      if (editingId === row.id) {
                        setEditingId(null);
                        reset(EMPTY_DRUG);
                      }
                    }}
                  >
                    <Trash2 className="size-3.5 text-muted" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!rows.length && (
          <div className="flex min-h-48 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="rounded-full bg-secondary p-3 text-muted">
              <ClipboardPlus className="size-5" />
            </div>
            <p className="text-body text-muted">
              Chưa có thuốc trong đơn. Vui lòng nhập thông tin thuốc phía trên
              để thêm vào đơn.
            </p>
          </div>
        )}
      </Card>
      <footer className="sticky bottom-0 flex flex-wrap justify-between gap-3 rounded-app-lg border border-border bg-surface p-4">
        <Button variant="ghost" onClick={back} disabled={isSaving}>
          ← Quay lại phiên khám
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={back} disabled={isSaving}>
            Quay lại
          </Button>
          <Button
            disabled={isSaving || isReadOnly}
            onClick={async () => {
              if (isDirty || editingId) {
                toast.error(
                  "Hãy thêm hoặc cập nhật dòng thuốc đang nhập trước khi lưu đơn.",
                );
                return;
              }
              setIsSaving(true);
              try {
                const saved = await onUpdate({
                  prescriptionItems: rows,
                  updatedAt: baseVersion,
                });
                setRows(saved.prescriptionItems ?? []);
                setHasLocalChanges(false);
                toast.success("Đã lưu đơn thuốc.");
              } catch {
                return;
              } finally {
                setIsSaving(false);
              }
            }}
          >
            Lưu đơn thuốc
          </Button>
        </div>
      </footer>
    </div>
  );
}
