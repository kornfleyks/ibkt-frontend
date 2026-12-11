import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { OpenInNewIcon } from "../icons";
import BondedGroupOption from "./BondedGroupOption";
import { addMatchOption, chooseMatchOption, removeMatchOption } from "../../services/MatchingService";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../constants/statuses/activeApplicationsStatuses";
import SearchField from "../Common/SearchField";
import ShortlistPanel from "./ShortlistPanel";

const CONFIDENCE_OPTIONS = Object.values(ACTIVE_APPLICATIONS_STATUS_OPTIONS.MATCH_CONFIDENCE);

// The free-text application fields most relevant to picking a cat - there
// are no structured preference columns on the board.
const APPLICATION_FIELDS = [
  { key: "householdInformation", label: "Household" },
  { key: "existingPets", label: "Existing pets" },
  { key: "workSchedule", label: "Work schedule" },
  { key: "previousCatExperience", label: "Cat experience" },
];

function ApplicationSummary({ application }) {
  const fields = APPLICATION_FIELDS.filter((field) => application[field.key]);

  return (
    <Stack spacing={1.5}>
      <Button
        component={RouterLink}
        to={`/active-applications/${application.id}`}
        target="_blank"
        size="small"
        endIcon={<OpenInNewIcon />}
        sx={{ alignSelf: "flex-start" }}
      >
        Open application
      </Button>

      {fields.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No household or pet details on this application yet.
        </Typography>
      ) : (
        fields.map((field) => (
          <Box key={field.key}>
            <Typography variant="subtitle2" color="text.secondary">
              {field.label}
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>
              {application[field.key]}
            </Typography>
          </Box>
        ))
      )}
    </Stack>
  );
}

// One open option of the application, with its Choose and Remove buttons. An option whose cats were matched elsewhere
// since, or are no longer Adoption Ready, can only be removed.
function OptionRow({ option, busy, canChoose, onChoose, onRemove }) {
  const names = option.cats.map((cat) => cat.name).join(" & ");

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 160 }}>
        <Typography sx={{ fontWeight: 600 }}>{names || "A cat that no longer exists"}</Typography>
        <Typography variant="caption" color={option.available ? "text.secondary" : "error"}>
          {option.available ? `Added by ${option.addedByName ?? "the team"}` : "No longer available: matched elsewhere or not Adoption Ready"}
        </Typography>
      </Box>
      <Button size="small" onClick={onRemove} disabled={busy}>
        Remove
      </Button>
      <Button size="small" variant="contained" onClick={onChoose} disabled={busy || !option.available || !canChoose}>
        Choose this one
      </Button>
    </Stack>
  );
}

// The match dialog (client decision of 9 Dec 2026): the team adds one or more options, each a cat or a whole bonded group,
// without reserving them, and then chooses one. Choosing links its cats to the application, sets them to Reserved and
// releases the other options. `open` is driven by `application` being set; the parent passes a `key` per application so
// the state resets between opens.
function MatchDialog({ application, groups, options: initialOptions, onClose, onMatched }) {
  const [options, setOptions] = useState(initialOptions ?? []);
  const [selectedKey, setSelectedKey] = useState(null);
  const [search, setSearch] = useState("");
  const [matchConfidence, setMatchConfidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [changed, setChanged] = useState(false);

  const optionKeys = useMemo(() => new Set(options.map((option) => [...option.catIds].sort().join("-"))), [options]);

  const visibleGroups = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return groups;
    }

    return groups.filter((group) => group.cats.some((cat) => cat.name.toLowerCase().includes(term)));
  }, [groups, search]);

  const selectedGroup = groups.find((group) => group.key === selectedKey) ?? null;
  const selectedIsOption = selectedGroup ? optionKeys.has(selectedGroup.cats.map((cat) => String(cat.id)).sort().join("-")) : false;

  function handleClose() {
    if (!busy) {
      onClose({ changed });
    }
  }

  async function run(work) {
    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (err) {
      console.error("Match options:", err);
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const addOption = () =>
    run(async () => {
      setOptions(await addMatchOption(application.id, selectedGroup.cats.map((cat) => cat.id)));
      setSelectedKey(null);
      setChanged(true);
    });

  const removeOption = (option) =>
    run(async () => {
      setOptions(await removeMatchOption(application.id, option.id));
      setChanged(true);
    });

  const chooseOption = (option) =>
    run(async () => {
      const result = await chooseMatchOption(application.id, option.id, matchConfidence);

      onMatched({ application, names: option.cats.map((cat) => cat.name).join(" & "), failed: result.failed });
    });

  const selectedNames = selectedGroup?.cats.map((cat) => cat.name).join(" & ");

  return (
    <Dialog open onClose={handleClose} maxWidth="lg" fullWidth>
      <DialogTitle>Match {application.name}</DialogTitle>

      <DialogContent dividers>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <ApplicationSummary application={application} />
          </Grid>

          <Grid size={{ xs: 12, md: 8 }}>
            <Stack spacing={2}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Options
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  Add the cats that could suit {application.name}. An option does not reserve the cat. When one is agreed, choose it: its cats are reserved and the other options are released.
                </Typography>

                {options.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No options yet. Select a cat below and add it as an option.
                  </Typography>
                ) : (
                  <Stack spacing={1.5}>
                    {options.map((option) => (
                      <OptionRow key={option.id} option={option} busy={busy} canChoose={Boolean(matchConfidence)} onChoose={() => chooseOption(option)} onRemove={() => removeOption(option)} />
                    ))}
                    <TextField
                      select
                      required
                      size="small"
                      label="Match Confidence"
                      value={matchConfidence}
                      onChange={(event) => setMatchConfidence(event.target.value)}
                      disabled={busy}
                      helperText={matchConfidence ? " " : "Required to choose an option"}
                      sx={{ maxWidth: 240 }}
                    >
                      {CONFIDENCE_OPTIONS.map((option) => (
                        <MenuItem key={option} value={option}>
                          {option}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Stack>
                )}
              </Box>

              <ShortlistPanel
                applicationId={application.id}
                disabled={busy}
                isAvailable={(catId) => groups.some((group) => group.cats.some((cat) => String(cat.id) === String(catId)))}
                onChoose={(catId) => {
                  const group = groups.find((item) => item.cats.some((cat) => String(cat.id) === String(catId)));

                  if (group) {
                    setSearch("");
                    setSelectedKey(group.key);
                  }
                }}
              />

              <SearchField
                size="small"
                label="Search cats"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                disabled={busy}
              />

              {groups.length === 0 ? (
                <Typography color="text.secondary">
                  No cats are available to match. A cat needs the "Adoption Ready" status and no linked
                  adopter, and every cat in a bonded group must qualify.
                </Typography>
              ) : visibleGroups.length === 0 ? (
                <Typography color="text.secondary">No cats match "{search}".</Typography>
              ) : (
                <Stack spacing={1.5} sx={{ maxHeight: { md: 420 }, overflowY: "auto", pr: 0.5 }}>
                  {visibleGroups.map((group) => (
                    <BondedGroupOption
                      key={group.key}
                      group={group}
                      selected={group.key === selectedKey}
                      onSelect={() => !busy && setSelectedKey(group.key)}
                    />
                  ))}
                </Stack>
              )}
            </Stack>
          </Grid>
        </Grid>

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ gap: 1, flexWrap: "wrap" }}>
        <Button onClick={handleClose} disabled={busy}>
          Close
        </Button>

        <Button variant="outlined" onClick={addOption} disabled={!selectedGroup || selectedIsOption || busy}>
          {selectedIsOption ? "Already an option" : selectedGroup ? `Add ${selectedNames} as an option` : "Add as an option"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default MatchDialog;
