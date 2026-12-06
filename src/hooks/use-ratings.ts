import { useCallback } from "react";
import { toast } from "sonner";

import { apiFetch, revalidateAll, useApiMutation } from "@/lib/api";
import { errorText } from "@/lib/format";

/** Rate and un-rate projects; shared by the dashboard and the catalog. */
export function useRatings() {
  const setRating = useApiMutation<
    { repoId: number; value: number },
    { value: number }
  >("/api/ratings");

  const rate = useCallback(
    (repoId: number, value: number) => {
      void setRating({ repoId, value }).catch((error) =>
        toast.error(errorText(error)),
      );
    },
    [setRating],
  );

  const clear = useCallback((repoId: number) => {
    void apiFetch<{ ok: boolean }>(`/api/ratings?repoId=${repoId}`, {
      method: "DELETE",
    })
      .then(() => revalidateAll())
      .catch((error) => toast.error(errorText(error)));
  }, []);

  return { rate, clear };
}
