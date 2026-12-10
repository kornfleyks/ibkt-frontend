import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import OverviewTab from "../../components/ActiveApplications/Workspace/OverviewTab";
import ContractsTab from "../../components/ActiveApplications/Workspace/ContractsTab";
import PaymentsTab from "../../components/ActiveApplications/Workspace/PaymentsTab";
import PostAdoptionTab from "../../components/ActiveApplications/Workspace/PostAdoption/PostAdoptionTab";
import TravelTab from "../../components/ActiveApplications/Workspace/Travel/TravelTab";
import PageHeader from "../../components/PageHeader";
import { getActiveApplication } from "../../services/ActiveApplicationsService";
import { useLoading } from "../../context/LoadingContext";
import { Box, Stack, Tabs, Tab } from "@mui/material";
import PreviewApplicationButton from "../../components/ActiveApplications/PreviewApplication/PreviewApplicationButton";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../constants/statuses/activeApplicationsStatuses";
import { activeApplicationWorkspaceTabs } from "../../config/activeApplicationWorkspaceTabs";
import DecisionActions from "../../components/ActiveApplications/DecisionActions";
import WithdrawApplicationButton from "../../components/ActiveApplications/WithdrawApplicationButton";
import WithdrawnNotice from "../../components/ActiveApplications/WithdrawnNotice";
import EmailApplicantButton from "../../components/ActiveApplications/EmailApplicantButton";
import MatchPackButton from "../../components/ActiveApplications/MatchPackButton";
import { APPLICATION_STAGE_ACTIONS } from "../../config/applicationStageActions";
import useTabParam from "../../hooks/useTabParam";
import useAuth from "../../hooks/useAuth";
import { canSeeApplication } from "../../utils/ownership";
import NotAssignedNotice from "../../components/Common/NotAssignedNotice";
import ActivityTab from "../../components/ActivityLog/ActivityTab";
import CommunicationsTab from "../../components/Communications/CommunicationsTab";
import TasksTab from "../../components/Tasks/TasksTab";
import DebriefTab from "../../components/ActiveApplications/Workspace/DebriefTab";
import ScreeningTab from "../../components/ActiveApplications/Workspace/Screening/ScreeningTab";
import ReferencesTab from "../../components/ActiveApplications/Workspace/References/ReferencesTab";
import { ACTIVE_APPLICATIONS } from "../../constants/boards/activeApplications";

function ActiveApplicationWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();

  const [application, setApplication] = useState(null);
  const [tab, setTab] = useTabParam(activeApplicationWorkspaceTabs);

  const { showLoading, hideLoading } = useLoading();

  async function loadActiveApplication() {
    showLoading("Loading application...");

    try {
      const data = await getActiveApplication(id);
      setApplication(data);
    } finally {
      hideLoading();
    }
  }

  useEffect(() => {
    loadActiveApplication();
  }, [id]);

  if (!application) {
    return null;
  }

  if (!canSeeApplication(application, user)) {
    return <NotAssignedNotice backTo="/active-applications" backLabel="Back to applications" />;
  }

  const stageActions = APPLICATION_STAGE_ACTIONS[application.adoptionStage];

  return (
    <>
      <PageHeader
        title={application.name}
        subtitle={application.adoptionStage}
        actions={
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <PreviewApplicationButton key={application.id} applicationId={application.id} applicationName={application.name} />

            {application.linkedCatIds.length > 0 && <MatchPackButton key={`pack-${application.id}`} applicationId={application.id} />}

            {[ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.NEW_APPLICATION, ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.ACTIVE_APPLICATION].includes(application.adoptionStage) && (
              <EmailApplicantButton key={`email-${application.id}`} applicationId={application.id} applicantName={application.name} />
            )}

            {[ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.NEW_APPLICATION, ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.ACTIVE_APPLICATION].includes(application.adoptionStage) && (
              <WithdrawApplicationButton
                key={`withdraw-${application.id}`}
                applicationId={application.id}
                applicationName={application.name}
                onWithdrawn={() => loadActiveApplication()}
              />
            )}

            {stageActions && (
              <DecisionActions
                applicationId={application.id}
                applicationName={application.name}
                actions={stageActions.actions.map((action) => ({
                  ...action,
                  disabledReason: action.blockedReason?.(application, user) ?? null,
                  confirmDetail: action.confirmDetail?.(application),
                }))}
                disabledReason={stageActions.blockedReason(application)}
                // Reloaded, not just the stage: approving or rejecting also
                // changes the linked cats on the server.
                onDecision={() => loadActiveApplication()}
              />
            )}
          </Stack>
        }
      />
      {application.adoptionStage === ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.ARCHIVED_APPLICATION && <WithdrawnNotice applicationId={application.id} />}
      <Box sx={{ mb: 3 }}>
        <Tabs
          value={tab}
          onChange={(event, newValue) => setTab(newValue)}
          variant="scrollable"
          scrollButtons="auto"
        >
          {activeApplicationWorkspaceTabs.map((workspaceTab) => (
            <Tab key={workspaceTab.label} label={workspaceTab.label} />
          ))}
        </Tabs>
      </Box>
      {activeApplicationWorkspaceTabs[tab].slug === "overview" && (
        <OverviewTab
          application={application}
          onApplicationChange={(updates) => setApplication((current) => ({ ...current, ...updates }))}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "communications" && (
        <CommunicationsTab boardId={ACTIVE_APPLICATIONS.BOARD_ID} itemId={application.id} />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "tasks" && (
        <TasksTab
          link={{ applicationId: application.id }}
          noun="application"
          pageKey="applicationTasks"
          ownTasksOnly={false}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "screening" && (
        <ScreeningTab
          application={application}
          onApplicationChange={(updates) => setApplication((current) => ({ ...current, ...updates }))}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "debrief" && <DebriefTab application={application} />}
      {activeApplicationWorkspaceTabs[tab].slug === "references" && (
        <ReferencesTab
          application={application}
          onApplicationChange={(updates) => setApplication((current) => ({ ...current, ...updates }))}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "travel" && <TravelTab application={application} />}
      {activeApplicationWorkspaceTabs[tab].slug === "contracts" && (
        <ContractsTab
          application={application}
          onApplicationChange={(updates) => setApplication((current) => ({ ...current, ...updates }))}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "payments" && (
        <PaymentsTab
          application={application}
          onApplicationChange={(updates) => setApplication((current) => ({ ...current, ...updates }))}
        />
      )}
      {activeApplicationWorkspaceTabs[tab].slug === "post-adoption" && <PostAdoptionTab application={application} />}
      {activeApplicationWorkspaceTabs[tab].slug === "activity" && (
        <ActivityTab boardId={ACTIVE_APPLICATIONS.BOARD_ID} itemId={application.id} />
      )}
    </>
  );
}

export default ActiveApplicationWorkspace;
