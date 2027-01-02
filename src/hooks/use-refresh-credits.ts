import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Reads the wallet again at once. Call it after every AI action that uses credits, also after a failed one, so the top bar and every other credit count agree. */
export function useRefreshCredits() {
  const qc = useQueryClient();
  return useCallback(() => { for (const key of ["wallet", "my-account", "event-report", "org-overview"]) void qc.invalidateQueries({ queryKey: [key] }); }, [qc]);
}
