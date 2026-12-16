"use client";

import { useCallback, useEffect, useState } from "react";
import { useEposApi } from "./eposApi";
import { getSavedReader, saveReader } from "./storage";
import type { Reader, ReadersResponse } from "../types/epos";

type TillState = { org: string; reader: Reader | null; loaded: boolean };

/**
 * This device's till for an organisation: the one it last used, or the organisation's only till.
 * Remembered per organisation, so it follows the device between events.
 */
export function useTill(org: string) {
  const api = useEposApi(org);
  const [state, setState] = useState<TillState>({ org: "", reader: null, loaded: false });

  useEffect(() => {
    if (!org) return;
    let cancelled = false;
    const savedId = getSavedReader(org);
    api<ReadersResponse>("/readers")
      .then(({ readers }) => readers.find((r) => r.id === savedId) ?? (readers.length === 1 ? readers[0]! : null))
      .catch(() => null)
      .then((reader) => {
        if (!cancelled) setState({ org, reader, loaded: true });
      });
    return () => {
      cancelled = true;
    };
  }, [api, org]);

  const choose = useCallback(
    (reader: Reader | null) => {
      setState({ org, reader, loaded: true });
      saveReader(org, reader?.id ?? null);
    },
    [org],
  );

  // Until the new organisation's tills load, don't show the last organisation's till.
  const current = state.org === org ? state : { reader: null, loaded: false };
  return { reader: current.reader, loaded: current.loaded, choose };
}
