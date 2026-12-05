import { Box, Card, CardActionArea, CardContent, Chip, Stack, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";

import { PIPELINE_STAGES, pipelineStageOf } from "../../constants/applicationPipeline";

// Every adoption at a glance (client brief, 30 Nov 2026): one column for each step of the journey, each card with
// the owner. The column of an application is worked out from its record (applicationPipeline.js), so nothing here
// is edited: a card moves when staff fill in the next step. Rejected and archived applications are not shown.
function ApplicationPipeline({ applications }) {
  const navigate = useNavigate();
  const columns = PIPELINE_STAGES.map((stage) => ({ ...stage, items: applications.filter((application) => pipelineStageOf(application) === stage.key) }));

  return (
    <Box sx={{ display: "flex", gap: 2, overflowX: "auto", pb: 1, alignItems: "flex-start" }}>
      {columns.map((column) => (
        <Box key={column.key} sx={{ minWidth: 250, width: 250, flexShrink: 0, bgcolor: "action.hover", borderRadius: 2, p: 1.5 }}>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1.5 }}>
            <Typography variant="subtitle2">{column.label}</Typography>
            <Chip size="small" label={column.items.length} />
          </Stack>

          <Stack spacing={1}>
            {column.items.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                None
              </Typography>
            )}

            {column.items.map((application) => (
              <Card key={application.id} variant="outlined">
                <CardActionArea onClick={() => navigate(`/active-applications/${application.id}`)}>
                  <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                      {application.name}
                    </Typography>

                    {application.linkedCatName && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        Cat: {application.linkedCatName}
                      </Typography>
                    )}

                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      Owner: {application.caseOwner || "Unassigned"}
                    </Typography>

                    {application.assignedVolunteer && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        Volunteer: {application.assignedVolunteer}
                      </Typography>
                    )}
                  </CardContent>
                </CardActionArea>
              </Card>
            ))}
          </Stack>
        </Box>
      ))}
    </Box>
  );
}

export default ApplicationPipeline;
