import { useCallback, useEffect, useState } from "react";
import type { ApiResult } from "../types";

/** Loads data on mount. `load` must be stable between renders, such as an api method. */
export function useLoad<T>(load: () => Promise<ApiResult<T>>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const res = await load();
    if (res.ok) setData(res.data);
    setError(res.ok ? null : res.error.message);
  }, [load]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, reload };
}
