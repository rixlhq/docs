import {sample} from "openapi-sampler";
import {m} from "@/paraglide/messages";
import {getLocale} from "@/paraglide/runtime";
import type {RequestMediaTypeLite, ResponseMediaTypeLite} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  // Stryker disable next-line ConditionalExpression: non-records pass through unchanged, so flipped guards produce identical output.
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStatusCode(value: string): number | null {
  const statusCode = Number(value);
  return Number.isFinite(statusCode) ? statusCode : null;
}

function applyStatusCodeNormalization(
  record: Record<string, unknown>,
  normalized: Record<string, unknown>,
  statusCode: number | null
): boolean {
  if (statusCode === null) return false;

  let changed = false;
  if (typeof record.code === "number" && record.code !== statusCode) {
    normalized.code = statusCode;
    changed = true;
  }
  if (typeof record.code === "string" && record.code !== String(statusCode)) {
    normalized.code = statusCode;
    changed = true;
  }

  return changed;
}

function applyErrorMessageNormalization(
  normalized: Record<string, unknown>,
  responseDescription: string | undefined,
  statusCode: number | null
): boolean {
  const errorMessage = typeof responseDescription === "string" ? responseDescription.trim() : "";
  const isErrorStatus = statusCode !== null && statusCode >= 400;
  if (errorMessage.length === 0 || !isErrorStatus) return false;
  if (typeof normalized.error !== "string" || normalized.error === errorMessage) return false;

  normalized.error = errorMessage;
  return true;
}

export function normalizeResponseSample(sampleValue: unknown, responseCode: string, responseDescription?: string): unknown {
  if (!isRecord(sampleValue)) return sampleValue;

  const statusCode = parseStatusCode(responseCode);
  const normalized: Record<string, unknown> = {...sampleValue};
  let changed = false;

  changed = applyStatusCodeNormalization(sampleValue, normalized, statusCode) || changed;
  changed = applyErrorMessageNormalization(normalized, responseDescription, statusCode) || changed;

  return changed ? normalized : sampleValue;
}

export function collectResponseExamples(
  media: ResponseMediaTypeLite
): Array<{label: string; labelLang?: string; description?: string; sample: unknown}> {
  if (media.examples) {
    return Object.entries(media.examples).map(([key, entry]) => ({
      ...(entry.summary ? {label: entry.summary} : {label: m.apiExampleLabelWithKey({key}), labelLang: getLocale()}),
      description: entry.description,
      sample: entry.value,
    }));
  }

  if (media.example !== undefined) {
    return [
      {
        label: m.apiExampleLabel(),
        labelLang: getLocale(),
        sample: media.example,
      },
    ];
  }

  if (media.schema !== undefined) {
    return [
      {
        label: m.apiExampleLabel(),
        labelLang: getLocale(),
        sample: sampleSchema(media.schema),
      },
    ];
  }

  return [];
}

function sampleSchema(schema: unknown): unknown {
  // Stryker disable next-line all: the try/catch returns the schema either way.
  if (!schema || typeof schema !== "object") return schema;
  try {
    return sample(schema as object);
  } catch {
    return schema;
  }
}

export function getRequestExample(media: RequestMediaTypeLite): unknown {
  if (media.examples) {
    const firstExample = Object.values(media.examples)[0];
    if (firstExample && "value" in firstExample) return firstExample.value;
  }
  if (media.example !== undefined) return media.example;
  return sampleSchema(media.schema);
}
