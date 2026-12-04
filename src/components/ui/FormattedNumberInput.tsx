"use client";

import React, { useRef, useLayoutEffect } from "react";
import {
  formatArInput,
  normalizePastedNumber,
} from "@/lib/number-format";

export interface FormattedNumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (formattedValue: string) => void;
  allowDecimals?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
}

/**
 * Input numérico con formato argentino (es-AR):
 * - "." automático al formar miles y millones.
 * - "," como separador decimal.
 * - Preserva la posición del cursor al insertar/borrar separadores de miles.
 */
export function FormattedNumberInput({
  value,
  onValueChange,
  allowDecimals = true,
  maxDecimals = 6,
  allowNegative = false,
  inputMode,
  onPaste,
  ...rest
}: FormattedNumberInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCursorRef = useRef<number | null>(null);

  const displayValue = formatArInput(value, {
    allowDecimals,
    maxDecimals,
    allowNegative,
  });

  useLayoutEffect(() => {
    if (pendingCursorRef.current !== null && inputRef.current) {
      const pos = Math.min(pendingCursorRef.current, displayValue.length);
      inputRef.current.setSelectionRange(pos, pos);
      pendingCursorRef.current = null;
    }
  }, [displayValue]);

  const computeCursorAfterFormat = (
    rawBeforeFormat: string,
    rawCursor: number | null,
    formatted: string
  ): number | null => {
    if (rawCursor === null) return null;

    // Contamos cuántos caracteres significativos (dígitos, coma, signo) había antes del cursor
    const sliceBeforeCursor = rawBeforeFormat.slice(0, rawCursor);
    const sigCharsBefore = sliceBeforeCursor.replace(/[^0-9,-]/g, "").length;

    if (sigCharsBefore === 0) return 0;

    let count = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (/[0-9,-]/.test(formatted[i])) {
        count++;
        if (count === sigCharsBefore) {
          return i + 1;
        }
      }
    }
    return formatted.length;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const rawCursor = e.target.selectionStart;

    const formatted = formatArInput(raw, {
      allowDecimals,
      maxDecimals,
      allowNegative,
    });

    pendingCursorRef.current = computeCursorAfterFormat(
      raw,
      rawCursor,
      formatted
    );

    onValueChange(formatted);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (onPaste) {
      onPaste(e);
      if (e.defaultPrevented) return;
    }

    const pasted = e.clipboardData?.getData("text");
    if (!pasted) return;

    const normalized = normalizePastedNumber(pasted, allowDecimals);
    if (normalized !== pasted) {
      e.preventDefault();
      const input = inputRef.current;
      const start = input?.selectionStart ?? displayValue.length;
      const end = input?.selectionEnd ?? displayValue.length;
      const combined =
        displayValue.slice(0, start) + normalized + displayValue.slice(end);
      const formatted = formatArInput(combined, {
        allowDecimals,
        maxDecimals,
        allowNegative,
      });
      pendingCursorRef.current = formatted.length;
      onValueChange(formatted);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={inputMode ?? (allowDecimals ? "decimal" : "numeric")}
      value={displayValue}
      onChange={handleChange}
      onPaste={handlePaste}
      {...rest}
    />
  );
}
