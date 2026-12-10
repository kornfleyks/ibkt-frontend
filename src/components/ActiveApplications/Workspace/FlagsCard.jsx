import { useEffect, useState } from "react";
import { Alert, AlertTitle, Stack } from "@mui/material";

import SectionCard from "../../Common/SectionCard";
import { getApplicationFlags } from "../../../services/ActiveApplicationsService";

// The answers on this application's forms that depart from an IBKT requirement (server/applicationFlags/rules.js). Mia is
// told when each one arrives. The card only shows what the applicant answered: a person decides what it means. Nothing
// shows when there is no flag.
function FlagsCard({ application }) {
  const [flags, setFlags] = useState([]);

  useEffect(() => {
    let cancelled = false;

    getApplicationFlags(application.id)
      .then((list) => !cancelled && setFlags(list))
      .catch((err) => console.error("Failed to load the application flags:", err));

    return () => {
      cancelled = true;
    };
  }, [application.id]);

  if (flags.length === 0) return null;

  return (
    <SectionCard title="Flagged for Mia">
      <Stack spacing={1.5}>
        {flags.map((flag) => (
          <Alert key={flag.key} severity="warning">
            <AlertTitle>
              {flag.title} ({flag.source})
            </AlertTitle>
            {flag.detail}
          </Alert>
        ))}
      </Stack>
    </SectionCard>
  );
}

export default FlagsCard;
