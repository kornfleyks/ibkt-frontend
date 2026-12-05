import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getActiveApplications, getWithdrawals, getBriefs } from "../services/ActiveApplicationsService";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../constants/statuses/activeApplicationsStatuses";
import { useLoading } from "../context/LoadingContext";
import useAuth from "../hooks/useAuth";
import { isAdminRole } from "../constants/roles";
import ActiveApplicationCard from "../components/ActiveApplications/ActiveApplicationCard";
import Grid from "@mui/material/Grid";
import PageHeader from "../components/PageHeader";
import Button from "@mui/material/Button";
import { AddIcon } from "../components/icons";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Typography from "@mui/material/Typography";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import ApplicationPipeline from "../components/ActiveApplications/ApplicationPipeline";
import { isReadyForMia } from "../constants/applicationPipeline";
import useTabParam from "../hooks/useTabParam";
import useMyCasesFilter from "../hooks/useMyCasesFilter";
import MyCasesToggle from "../components/Common/MyCasesToggle";
import Stack from "@mui/material/Stack";
import { searchText } from "../utils/searchText";
import AddApplicationDialog from "../components/ActiveApplications/AddApplicationDialog/AddApplicationDialog";
import SearchField from "../components/Common/SearchField";
import useCreationOrder from "../hooks/useCreationOrder";
import OrderByDateField from "../components/Common/OrderByDateField";
import { sortByCreationDate } from "../utils/creationOrder";

const { ADOPTION_STAGE } = ACTIVE_APPLICATIONS_STATUS_OPTIONS;

// `matches(application, withdrawals)` says which applications a tab lists. Ready for Mia is an active application
// that can be approved (applicationPipeline.js); Withdrawn is an archived one with a withdrawal reason.
const TABS = [
  { label: "New Applications", slug: "new-applications", matches: (application) => application.adoptionStage === ADOPTION_STAGE.NEW_APPLICATION },
  { label: "Active", slug: "active", matches: (application) => application.adoptionStage === ADOPTION_STAGE.ACTIVE_APPLICATION },
  { label: "Ready for Mia", slug: "ready-for-mia", matches: isReadyForMia },
  { label: "Rejected", slug: "rejected", matches: (application) => application.adoptionStage === ADOPTION_STAGE.REJECTED_APPLICATION },
  {
    label: "Withdrawn",
    slug: "withdrawn",
    matches: (application, withdrawals) => application.adoptionStage === ADOPTION_STAGE.ARCHIVED_APPLICATION && Boolean(withdrawals[application.id]),
  },
];

function ActiveApplications() {
  const [applications, setApplications] = useState([]);
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState({});
  const [briefs, setBriefs] = useState({});
  const [tab, setTab] = useTabParam(TABS);
  const { showLoading, hideLoading } = useLoading();
  const myCases = useMyCasesFilter("activeApplications");
  const [addOpen, setAddOpen] = useState(false);
  // Kept in the URL (?q=) so it survives a reload and can be linked to.
  const [searchParams, setSearchParams] = useSearchParams();
  const [order, setOrder] = useCreationOrder();
  const search = searchParams.get("q") ?? "";
  const pipeline = searchParams.get("view") === "pipeline";

  function setView(view) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);

        if (view === "pipeline") next.set("view", "pipeline");
        else next.delete("view");

        return next;
      },
      { replace: true },
    );
  }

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

  async function loadActiveApplications() {
    showLoading("Loading active applications...");

    try {
      const [data, withdrawn, written] = await Promise.all([getActiveApplications(), getWithdrawals().catch(() => ({})), (isAdminRole(user?.role) ? getBriefs().catch(() => ({})) : Promise.resolve({}))]);
      setApplications(data);
      setWithdrawals(withdrawn);
      setBriefs(written);
    } finally {
      hideLoading();
    }
  }

  useEffect(() => {
    loadActiveApplications();
  }, []);

  const searchIndex = useMemo(() => new Map(applications.map((application) => [application.id, searchText(application)])), [applications]);
  const term = search.trim().toLowerCase();
  const matching = myCases.filter(applications).filter((application) => !term || searchIndex.get(application.id)?.includes(term));
  const visibleApplications = sortByCreationDate(
    matching.filter((application) => TABS[tab].matches(application, withdrawals)),
    order,
  );

  return (
    <>
      <PageHeader
        title="Applications"
        subtitle="Manage active applications"
        actions={
          <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
            {myCases.canToggle && <MyCasesToggle enabled={myCases.enabled} onChange={myCases.setEnabled} />}

            <ToggleButtonGroup size="small" exclusive value={pipeline ? "pipeline" : "list"} onChange={(event, value) => value && setView(value)} aria-label="View">
              <ToggleButton value="list">List</ToggleButton>
              <ToggleButton value="pipeline">Pipeline</ToggleButton>
            </ToggleButtonGroup>

            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setAddOpen(true)}
              sx={{
                minWidth: 140,
              }}
            >
              Add Application
            </Button>
          </Stack>
        }
      />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          {!pipeline && (
            <Tabs
              value={tab}
              onChange={(event, newValue) => setTab(newValue)}
              variant="scrollable"
              scrollButtons="auto"
            >
              {TABS.map((item) => (
                <Tab
                  key={item.label}
                  label={`${item.label} (${matching.filter((application) => item.matches(application, withdrawals)).length})`}
                />
              ))}
            </Tabs>
          )}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }}>
            <SearchField
            id="applications-search"
            size="small"
            label="Search applications"
            placeholder="Name, email, phone, cat, owner, answers..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ flex: 1, maxWidth: { sm: 420 } }}
          />
            <OrderByDateField value={order} onChange={setOrder} />
          </Stack>
        </CardContent>
      </Card>

      {pipeline ? (
        <ApplicationPipeline applications={matching} />
      ) : visibleApplications.length === 0 ? (
        <Typography color="text.secondary">
          {term ? `No applications in this stage match "${search.trim()}".` : "No applications in this stage."}
        </Typography>
      ) : (
        <Grid container spacing={3}>
          {visibleApplications.map((application) => (
            <Grid
              key={application.id}
              size={{
                xs: 12,
                md: 6,
                lg: 4,
              }}
            >
              <ActiveApplicationCard application={application} brief={TABS[tab].slug === "ready-for-mia" ? briefs[application.id] : null} />
            </Grid>
          ))}
        </Grid>
      )}

      <AddApplicationDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        // New applications start as New Application - show that tab.
        onCreated={() => {
          setTab(TABS.findIndex((item) => item.slug === "new-applications"));
          loadActiveApplications();
        }}
      />
    </>
  );
}

export default ActiveApplications;
