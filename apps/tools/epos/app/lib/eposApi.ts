"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback } from "react";

export const apiBaseUrl = process.env.NEXT_PUBLIC_DANCE_ENGINE_API;

export class EposApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "EposApiError";
    this.status = status;
  }
}

/** Calls the Dance Engine EPOS API for one organisation with the signed-in user's token. */
export function useEposApi(org: string) {
  const { getToken } = useAuth();

  return useCallback(
    async <T,>(path: string, init?: { method?: string; body?: unknown }): Promise<T> => {
      if (!apiBaseUrl) {
        throw new EposApiError("The Dance Engine API URL is not configured.", 0);
      }
      const token = await getToken();
      let response: Response;
      try {
        response = await fetch(`${apiBaseUrl}/${org}/epos${path}`, {
          method: init?.method ?? "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
          },
          body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
        });
      } catch {
        throw new EposApiError("Can't reach Dance Engine. Check this device's internet connection.", 0);
      }

      const data = (response.headers.get("content-type") ?? "").includes("application/json")
        ? await response.json()
        : null;
      if (!response.ok) {
        const message = typeof data?.message === "string" ? data.message : `Something went wrong (${response.status}).`;
        throw new EposApiError(message, response.status);
      }
      return data as T;
    },
    [getToken, org],
  );
}

export const errorMessage = (error: unknown, fallback = "Something went wrong.") =>
  error instanceof Error && error.message ? error.message : fallback;
