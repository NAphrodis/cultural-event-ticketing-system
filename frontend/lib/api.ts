
"use client";

import { getCurrentAccessToken } from "@/lib/supabase";

/**
 * Standard successful response returned by Django.
 */
export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

/**
 * Standard error returned by Django.
 */
export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type AuthMode = "required" | "optional" | "none";

/**
 * Central API error class.
 * Components can inspect status and code to show appropriate messages.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: unknown
  ) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Request options used by the centralized API client.
 */
export interface ApiRequestOptions
  extends Omit<RequestInit, "body" | "headers"> {
  auth?: AuthMode;
  body?: unknown;
  headers?: HeadersInit;
}

/**
 * Options for GET and DELETE helper methods.
 */
export type ApiOptions = Omit<ApiRequestOptions, "method" | "body">;

/**
 * Options for POST and PATCH helper methods.
 */
export type ApiBodyOptions = Omit<ApiRequestOptions, "method">;

function getApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (!configuredUrl) {
    throw new ApiError(
      "NEXT_PUBLIC_API_BASE_URL is not configured.",
      0,
      "API_CONFIGURATION_ERROR"
    );
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(configuredUrl);
  } catch {
    throw new ApiError(
      "The Django API base URL is invalid.",
      0,
      "API_CONFIGURATION_ERROR"
    );
  }

  if (
    parsedUrl.protocol !== "http:" &&
    parsedUrl.protocol !== "https:"
  ) {
    throw new ApiError(
      "The Django API URL must use HTTP or HTTPS.",
      0,
      "API_CONFIGURATION_ERROR"
    );
  }

  return configuredUrl.replace(/\/+$/, "");
}

function buildApiUrl(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new ApiError(
      "API paths must be relative paths beginning with '/'.",
      0,
      "INVALID_API_PATH"
    );
  }

  return `${getApiBaseUrl()}${path}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

/**
 * Extracts a useful error message from Django or DRF responses.
 * Supports both the project's custom error envelope and
 * standard Django REST Framework error responses.
 */
function extractErrorMessage(payload: unknown): string | null {
  if (!isRecord(payload)) {
    return null;
  }

  const error = isRecord(payload.error) ? payload.error : null;

  if (typeof error?.message === "string") {
    return error.message;
  }

  if (typeof payload.detail === "string") {
    return payload.detail;
  }

  if (typeof payload.message === "string") {
    return payload.message;
  }

  const validationMessages = Object.entries(payload)
    .filter(([key]) => !["success", "error", "message"].includes(key))
    .flatMap(([field, value]) => {
      const messages = Array.isArray(value) ? value : [value];

      return messages
        .filter((message): message is string =>
          typeof message === "string"
        )
        .map((message) => `${field}: ${message}`);
    });

  return validationMessages.length > 0
    ? validationMessages.join("; ")
    : null;
}

function createApiError(
  payload: unknown,
  status: number,
  statusText: string
): ApiError {
  const root = isRecord(payload) ? payload : null;
  const error = isRecord(root?.error) ? root.error : null;

  const code =
    typeof error?.code === "string"
      ? error.code
      : typeof root?.code === "string"
        ? root.code
        : `HTTP_${status}`;

  const message =
    extractErrorMessage(payload) ??
    `The request failed with HTTP ${status} ${statusText}.`;

  return new ApiError(message, status, code, payload);
}

/**
 * Centralized HTTP request function.
 *
 * - Adds the current Supabase access token when required.
 * - Sends JSON request bodies.
 * - Expects the standard Django success envelope.
 * - Converts server errors into ApiError instances.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const {
    auth = "required",
    body,
    headers: suppliedHeaders,
    ...requestOptions
  } = options;

  const headers = new Headers(suppliedHeaders);

  headers.set("Accept", "application/json");

  let requestBody: BodyInit | undefined;

  if (body !== undefined) {
    if (body instanceof FormData) {
      // Let the browser set the multipart boundary automatically.
      requestBody = body;
      headers.delete("Content-Type");
    } else {
      try {
        requestBody = JSON.stringify(body);
      } catch {
        throw new ApiError(
          "The request body could not be converted to JSON.",
          0,
          "INVALID_REQUEST_BODY"
        );
      }

      if (requestBody === undefined) {
        throw new ApiError(
          "The request body is not valid JSON data.",
          0,
          "INVALID_REQUEST_BODY"
        );
      }

      headers.set("Content-Type", "application/json");
    }
  }

  if (auth === "none") {
    headers.delete("Authorization");
  } else {
    let accessToken: string | null;

    try {
      accessToken = await getCurrentAccessToken();
    } catch {
      throw new ApiError(
        "Unable to retrieve the authentication session.",
        401,
        "AUTH_SESSION_ERROR"
      );
    }

    if (!accessToken && auth === "required") {
      throw new ApiError(
        "You must log in before performing this action.",
        401,
        "AUTH_REQUIRED"
      );
    }

    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    } else {
      headers.delete("Authorization");
    }
  }

  let response: Response;

  try {
    response = await fetch(buildApiUrl(path), {
      ...requestOptions,
      method: requestOptions.method ?? (body === undefined ? "GET" : "POST"),
      headers,
      body: requestBody,
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Unable to connect to the Django server. Check that the backend is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (response.status === 204) {
    if (!response.ok) {
      throw createApiError(null, response.status, response.statusText);
    }

    return undefined as T;
  }

  const responseText = await response.text();

  let payload: unknown = null;

  if (responseText.trim()) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      if (response.ok) {
        throw new ApiError(
          "The server returned an invalid JSON response.",
          response.status,
          "INVALID_API_RESPONSE"
        );
      }
    }
  }

  if (!response.ok) {
    throw createApiError(
      payload,
      response.status,
      response.statusText
    );
  }

  if (!isRecord(payload) || payload.success !== true || !("data" in payload)) {
    throw new ApiError(
      "The server response does not match the expected API format.",
      response.status,
      "INVALID_API_RESPONSE",
      payload
    );
  }

  return payload.data as T;
}

/* -------------------------------------------------
   HTTP helper methods
-------------------------------------------------- */

export function apiGet<T>(
  path: string,
  options: ApiOptions = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "GET",
  });
}

export function apiPost<T>(
  path: string,
  body: unknown,
  options: ApiOptions = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "POST",
    body,
  });
}

export function apiPatch<T>(
  path: string,
  body: unknown,
  options: ApiOptions = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "PATCH",
    body,
  });
}

export function apiDelete<T = void>(
  path: string,
  options: ApiOptions = {}
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "DELETE",
  });
}

/* -------------------------------------------------
   Django API endpoint definitions
-------------------------------------------------- */

export const API_ROUTES = {
  events: "/api/events/",

  event: (eventId: string) =>
    `/api/events/${encodeURIComponent(eventId)}/`,

  eventAnalytics: (eventId: string) =>
    `/api/events/${encodeURIComponent(eventId)}/analytics/`,

  tickets: "/api/tickets/",

  ticket: (ticketId: string) =>
    `/api/tickets/${encodeURIComponent(ticketId)}/`,

  cancelTicket: (ticketId: string) =>
    `/api/tickets/${encodeURIComponent(ticketId)}/cancel/`,

  scanTicket: "/api/tickets/scan/",
} as const;
