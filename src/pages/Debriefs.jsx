import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, CircularProgress, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";

import SectionCard from "../components/Common/SectionCard";
import useDateFormat from "../hooks/useDateFormat";
import { listDebriefs } from "../services/DebriefService";

// Every applicant who has a debrief, newest first, for all Admins and Volunteers. Volunteers pick up each other's cases, so they
// can read any debrief here even when the application page is not theirs.
function Debriefs() {
  const { formatDate } = useDateFormat();
  const [debriefs, setDebriefs] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    listDebriefs()
      .then((list) => !cancelled && setDebriefs(list))
      .catch((err) => {
        console.error("Failed to load the debriefs:", err);

        if (!cancelled) setError(err?.message || "Failed to load the debriefs.");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <Alert severity="error">{error}</Alert>;

  if (!debriefs) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress size={28} sx={{ color: "text.secondary" }} />
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={700}>
        Debriefs
      </Typography>

      <SectionCard>
        {debriefs.length === 0 ? (
          <Typography color="text.secondary">No debrief has been accepted yet. They are made on the Debrief tab of an application.</Typography>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>Applicant</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Latest version</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {debriefs.map((item) => (
                <TableRow key={item.applicationId} hover>
                  <TableCell>
                    <Link component={RouterLink} to={`/debriefs/${item.applicationId}`} underline="hover">
                      {item.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDate(new Date(item.updatedAt))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </Stack>
  );
}

export default Debriefs;
