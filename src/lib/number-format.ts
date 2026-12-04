/**
 * Utilidades de formateo y parseo numérico para Argentina (es-AR):
 * - Separador de miles: "." (punto)
 * - Separador decimal: "," (coma)
 */

export interface FormatArInputOptions {
  allowDecimals?: boolean;
  maxDecimals?: number;
  allowNegative?: boolean;
}

export interface FormatNumberToArOptions {
  minDecimals?: number;
  maxDecimals?: number;
}

/**
 * Formatea una cadena ingresada por el usuario al estándar argentino (es-AR):
 * - Inserta "." automáticamente para miles y millones.
 * - Mantiene "," como único separador decimal.
 * - Elimina caracteres inválidos.
 */
export function formatArInput(
  raw: string,
  options: FormatArInputOptions = {}
): string {
  const {
    allowDecimals = true,
    maxDecimals = 6,
    allowNegative = false,
  } = options;

  if (!raw) return "";

  let isNegative = false;
  let cleaned = raw.trim();

  if (allowNegative && cleaned.startsWith("-")) {
    isNegative = true;
  }

  // Eliminamos puntos existentes (los re-insertamos automáticamente como separadores de miles)
  // y cualquier carácter que no sea dígito o coma.
  cleaned = cleaned.replace(/\./g, "").replace(allowDecimals ? /[^0-9,]/g : /[^0-9]/g, "");

  if (!cleaned) {
    return isNegative ? "-" : "";
  }

  let intPart = cleaned;
  let decPart: string | null = null;

  if (allowDecimals) {
    const commaIndex = cleaned.indexOf(",");
    if (commaIndex !== -1) {
      intPart = cleaned.slice(0, commaIndex);
      // Ignoramos comas adicionales después de la primera
      decPart = cleaned.slice(commaIndex + 1).replace(/,/g, "");
      if (maxDecimals >= 0 && decPart.length > maxDecimals) {
        decPart = decPart.slice(0, maxDecimals);
      }
    }
  }

  // Normalizamos ceros a la izquierda en la parte entera
  if (intPart === "" && decPart !== null) {
    intPart = "0";
  } else if (intPart.length > 1) {
    intPart = intPart.replace(/^0+/, "") || "0";
  }

  // Insertamos "." cada 3 dígitos en la parte entera
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = isNegative ? "-" : "";

  if (decPart !== null) {
    return `${sign}${formattedInt},${decPart}`;
  }

  return `${sign}${formattedInt}`;
}

/**
 * Convierte un número JS (ej: 1234567.89) a string argentino (ej: "1.234.567,89").
 */
export function formatNumberToAr(
  value: number | null | undefined,
  options: FormatNumberToArOptions = {}
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }

  const { minDecimals = 0, maxDecimals = 6 } = options;

  return new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
    useGrouping: true,
  }).format(value);
}

/**
 * Parsea un string en formato argentino ("1.234.567,89") o un número a number JS.
 * Retorna NaN si está vacío o no es válido.
 */
export function parseArNumber(
  value: string | number | null | undefined
): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }
  if (!value) return NaN;

  const cleaned = value
    .trim()
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  if (!cleaned || cleaned === "-" || cleaned === ".") {
    return NaN;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Normaliza texto pegado desde portapapeles:
 * Si viene en formato US (ej: "1234.56" o "0.45", un solo punto y sin comas,
 * donde la parte decimal no tiene exactamente 3 dígitos o empieza en "0."),
 * convierte ese punto en coma antes de formatear.
 */
export function normalizePastedNumber(
  pasted: string,
  allowDecimals = true
): string {
  const trimmed = pasted.trim();
  if (!trimmed) return "";

  if (allowDecimals && !trimmed.includes(",")) {
    const dotMatches = trimmed.match(/\./g);
    if (dotMatches && dotMatches.length === 1) {
      const [beforeDot, afterDot] = trimmed.split(".");
      const isZeroDecimal = beforeDot === "0" || beforeDot === "-0";
      const notThousandsGroup = afterDot.length !== 3;
      if (isZeroDecimal || notThousandsGroup) {
        return `${beforeDot},${afterDot}`;
      }
    }
  }

  return trimmed;
}
