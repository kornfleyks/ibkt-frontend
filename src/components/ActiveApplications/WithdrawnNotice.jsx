import { useEffect, useState } from "react";
import { Alert } from "@mui/material";

import useDateFormat from "../../hooks/useDateFormat";
import { getWithdrawals } from "../../services/ActiveApplicationsService";

// Says that an archived application was withdrawn, by whom and why. Nothing shows for any other application.
function WithdrawnNotice({ applicationId }) {
  const { formatDate } = useDateFormat();
  const [withdrawal, setWithdrawal] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getWithdrawals()
      .then((all) => !cancelled && setWithdrawal(all[String(applicationId)] ?? null))
      .catch((err) => console.error("Failed to load the withdrawal:", err));

    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  if (!withdrawal) return null;

  return (
    <Alert severity="info" sx={{ mb: 3 }}>
      Withdrawn by {withdrawal.by || "a team member"} on {formatDate(withdrawal.at)}. Reason: {withdrawal.reason}
    </Alert>
  );
}

export default WithdrawnNotice;
