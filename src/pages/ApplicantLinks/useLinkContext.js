import { useEffect, useState } from "react";

import { getLinkContext } from "../../services/ApplicantFlowService";

// Opens an emailed link: { state: "loading" | "ready" | "invalid", context }. Any bad, expired or replaced code is
// "invalid", as the server answers the same for all of them.
export default function useLinkContext(kind, code) {
  const [result, setResult] = useState({ state: "loading", context: null });

  useEffect(() => {
    let cancelled = false;

    getLinkContext(kind, code)
      .then((context) => !cancelled && setResult({ state: "ready", context }))
      .catch(() => !cancelled && setResult({ state: "invalid", context: null }));

    return () => {
      cancelled = true;
    };
  }, [kind, code]);

  return result;
}
