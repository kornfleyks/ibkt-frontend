import { useState } from "react";
import { Divider, MenuItem, Stack, TextField, Typography } from "@mui/material";

import SectionCard from "../Common/SectionCard";
import InfoRow from "../Common/InfoRow";
import useDateFormat from "../../hooks/useDateFormat";
import DebriefSections from "./DebriefSections";
import AssessmentForm from "./AssessmentForm";

// The debrief of one applicant: the overview made from the record, a version of sections 1 to 4 (the newest by default, every
// earlier one can be opened), and section 5. `view` is DebriefService.getDebrief's answer. `controls` is what Admins and the
// Case Owner get to make or update it (DebriefControls). `onAssessmentSaved` receives the saved section 5.
function DebriefView({ view, controls = null, onAssessmentSaved }) {
  const { formatDateTime } = useDateFormat();
  const [picked, setPicked] = useState(null);
  const version = view.versions.find((item) => item.version === picked) ?? view.versions[0] ?? null;

  return (
    <Stack spacing={3}>
      <SectionCard title="Pre-adoption screening debrief">
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
          Confidential. Internal use only. Sections 1 to 4 are written by the AI from the case record and accepted by a person. Section 5 is completed by people.
        </Typography>

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Applicant overview
        </Typography>
        {view.overview.map((row) => (
          <InfoRow key={row.label} labelWidth={210} label={row.label} value={row.value} />
        ))}
      </SectionCard>

      {controls}

      <SectionCard>
        {version ? (
          <Stack spacing={3}>
            <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
              <TextField select size="small" label="Version" value={version.version} onChange={(event) => setPicked(event.target.value)} sx={{ minWidth: 160 }}>
                {view.versions.map((item) => (
                  <MenuItem key={item.version} value={item.version}>
                    {`Version ${item.version}${item === view.versions[0] ? " (latest)" : ""}`}
                  </MenuItem>
                ))}
              </TextField>
              <Typography variant="body2" color="text.secondary">
                {`Written ${formatDateTime(new Date(version.createdAt))}${version.createdBy ? ` by ${version.createdBy.name}` : ""}, accepted by ${version.acceptedBy?.name ?? "a team member"}.`}
              </Typography>
            </Stack>

            <DebriefSections output={version.output} />
          </Stack>
        ) : (
          <Typography color="text.secondary">No debrief has been accepted for this applicant yet.</Typography>
        )}

        <Divider sx={{ my: 3 }} />

        <AssessmentForm key={view.assessment?.reviewedAt ?? "new"} applicationId={view.applicationId} assessment={view.assessment} canEdit={view.canEdit} onSaved={onAssessmentSaved} />
      </SectionCard>
    </Stack>
  );
}

export default DebriefView;
