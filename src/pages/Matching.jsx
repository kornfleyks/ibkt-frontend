import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import PageHeader from "../components/PageHeader";
import MatchingApplicationCard from "../components/Matching/MatchingApplicationCard";
import MatchDialog from "../components/Matching/MatchDialog";
import UnmatchDialog from "../components/Matching/UnmatchDialog";
import { getActiveApplications } from "../services/ActiveApplicationsService";
import { getCats } from "../services/CatsService";
import { getMatchingStages } from "../services/AppSettingsService";
import { getAllMatchOptions, getMatchableGroups } from "../services/MatchingService";
import { useLoading } from "../context/LoadingContext";
import useTabParam from "../hooks/useTabParam";
import useMyCasesFilter from "../hooks/useMyCasesFilter";
import MyCasesToggle from "../components/Common/MyCasesToggle";
import { searchText } from "../utils/searchText";
import SearchField from "../components/Common/SearchField";
import useCreationOrder from "../hooks/useCreationOrder";
import OrderByDateField from "../components/Common/OrderByDateField";
import { sortByCreationDate } from "../utils/creationOrder";

const TABS = [
  { label: "Needs Match", slug: "needs-match", matched: false },
  { label: "Matched", slug: "matched", matched: true },
];

function isMatched(application) {
  return application.linkedCats.length > 0;
}

function describeOutcome(action, name, failed) {
  if (failed.length === 0) {
    return { severity: "success", text: `${name} ${action}.` };
  }

  return {
    severity: "warning",
    text: `${name} ${action}, but these changes didn't save: ${failed.join("; ")}. Check the records on Monday, or unmatch and try again.`,
  };
}

function Matching() {
  const [applications, setApplications] = useState([]);
  const [cats, setCats] = useState([]);
  const [stages, setStages] = useState([]);
  const [optionsByApplication, setOptionsByApplication] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [matching, setMatching] = useState(null);
  const [unmatching, setUnmatching] = useState(null);
  const [tab, setTab] = useTabParam(TABS);
  const myCases = useMyCasesFilter("matching");
  // Kept in the URL (?q=) so it survives a reload and can be linked to.
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";

  function setSearch(value) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);

        if (value) next.set("q", value);
        else next.delete("q");

        return next;
      },
      { replace: true },
    );
  }
  const { showLoading, hideLoading } = useLoading();

  function loadData() {
    showLoading("Loading matching...");

    Promise.all([getActiveApplications(), getCats(), getMatchingStages(), getAllMatchOptions()])
      .then(([applicationData, catData, stageData, optionData]) => {
        setLoadError(null);
        setOptionsByApplication(optionData);
        setApplications(applicationData);
        setCats(catData);
        setStages(stageData);
      })
      .catch((err) => {
        console.error("Failed to load matching data:", err);
        setLoadError("Failed to load applications and cats.");
      })
      .finally(hideLoading);
  }

  useEffect(() => {
    loadData();
  }, []);

  const matchableGroups = useMemo(() => getMatchableGroups(cats), [cats]);

  const [order, setOrder] = useCreationOrder();
  const searchIndex = useMemo(() => new Map(applications.map((application) => [application.id, searchText(application)])), [applications]);
  const term = search.trim().toLowerCase();

  const eligibleApplications = myCases.filter(applications).filter((application) =>
    stages.includes(application.adoptionStage),
  ).filter((application) => !term || searchIndex.get(application.id)?.includes(term));

  const visibleApplications = sortByCreationDate(
    eligibleApplications.filter((application) => isMatched(application) === TABS[tab].matched),
    order,
  );

  function handleCardClick(application) {
    setOutcome(null);

    if (isMatched(application)) {
      setUnmatching(application);
    } else {
      setMatching(application);
    }
  }

  // Always reload after a write - partial failures included - so the page
  // reflects what actually landed on Monday rather than what was intended.
  function handleMatched({ application, names, failed }) {
    setMatching(null);
    setOutcome(describeOutcome(`matched with ${names}`, application.name, failed));
    loadData();
  }

  function handleUnmatched({ application, failed }) {
    setUnmatching(null);
    setOutcome(describeOutcome("unmatched", application.name, failed));
    loadData();
  }

  // Only a dialog that added or removed an option needs a refresh: a plain
  // Close leaves everything as loaded.
  function handleMatchDialogClose({ changed } = {}) {
    setMatching(null);

    if (changed) {
      loadData();
    }
  }

  return (
    <>
      <PageHeader
        title="Matching"
        subtitle={`Match cats with applicants${stages.length ? ` (${stages.join(", ")})` : ""}`}
        actions={myCases.canToggle && <MyCasesToggle enabled={myCases.enabled} onChange={myCases.setEnabled} />}
      />

      {loadError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {loadError}
        </Alert>
      )}

      {outcome && (
        <Alert severity={outcome.severity} sx={{ mb: 2 }} onClose={() => setOutcome(null)}>
          {outcome.text}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Tabs
            value={tab}
            onChange={(event, newValue) => setTab(newValue)}
            variant="scrollable"
            scrollButtons="auto"
          >
            {TABS.map((item) => (
              <Tab
                key={item.slug}
                label={`${item.label} (${
                  eligibleApplications.filter(
                    (application) => isMatched(application) === item.matched,
                  ).length
                })`}
              />
            ))}
          </Tabs>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }}>
            <SearchField
            id="matching-search"
            size="small"
            label="Search applications"
            placeholder="Name, email, phone, cat..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ flex: 1, maxWidth: { sm: 420 } }}
          />
            <OrderByDateField value={order} onChange={setOrder} />
          </Stack>
        </CardContent>
      </Card>

      {visibleApplications.length === 0 ? (
        <Typography color="text.secondary">
          {term
            ? `No applications match "${search.trim()}".`
            : TABS[tab].matched ? "No matched applications." : "No applications waiting for a match."}
        </Typography>
      ) : (
        <Grid container spacing={3}>
          {visibleApplications.map((application) => (
            <Grid key={application.id} size={{ xs: 12, md: 6, lg: 4 }}>
              <MatchingApplicationCard
                application={application}
                optionCount={optionsByApplication[application.id]?.length ?? 0}
                onClick={() => handleCardClick(application)}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {matching && (
        <MatchDialog
          key={matching.id}
          application={matching}
          groups={matchableGroups}
          options={optionsByApplication[matching.id] ?? []}
          onClose={handleMatchDialogClose}
          onMatched={handleMatched}
        />
      )}

      {unmatching && (
        <UnmatchDialog
          key={unmatching.id}
          application={unmatching}
          onClose={() => setUnmatching(null)}
          onUnmatched={handleUnmatched}
        />
      )}
    </>
  );
}

export default Matching;
