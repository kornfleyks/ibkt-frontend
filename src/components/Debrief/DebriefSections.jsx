import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";

const text = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" };

function Section({ title, children }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

function RowsTable({ rows, columns, heads }) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {heads.map((head) => (
              <TableCell key={head} sx={{ fontWeight: 600 }}>
                {head}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {columns.map((column) => (
                <TableCell key={column} sx={{ ...text, verticalAlign: "top" }}>
                  {row[column]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

// Sections 1 to 4 of the debrief, as the AI wrote them (a run's output). Read only. Section 2 is shown even when it is empty,
// because an empty section is not a finding that the applicant meets the requirements.
function DebriefSections({ output }) {
  const nonAlignment = output.debriefNonAlignment ?? [];
  const outstanding = output.debriefOutstanding ?? [];

  return (
    <Stack spacing={3}>
      {output.debriefChanges ? (
        <Section title="What changed in this update">
          <Typography sx={text}>{output.debriefChanges}</Typography>
        </Section>
      ) : null}

      <Section title="1. Call debrief">
        <Typography sx={text}>{output.debriefCallNarrative}</Typography>
      </Section>

      <Section title="2. Non-alignment with IBKT requirements">
        {nonAlignment.length ? (
          <RowsTable rows={nonAlignment} columns={["reference", "statement"]} heads={["Standard / policy reference", "Applicant statement or documented non-alignment"]} />
        ) : (
          <Typography color="text.secondary">No non-alignment was identified. This does not establish that the requirements are met.</Typography>
        )}
      </Section>

      <Section title="3. Outstanding information and follow-up">
        {outstanding.length ? <RowsTable rows={outstanding} columns={["topic", "detail"]} heads={["Topic", "Outstanding information, discrepancy or action"]} /> : <Typography color="text.secondary">Nothing outstanding was recorded.</Typography>}
      </Section>

      <Section title="4. Agreed next steps">
        <Typography sx={text}>{output.debriefNextSteps}</Typography>
      </Section>
    </Stack>
  );
}

export default DebriefSections;
