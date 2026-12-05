import { Typography } from "@mui/material";

import SectionCard from "../../Common/SectionCard";
import SubmittedFiles from "../../Common/SubmittedFiles";
import useAuth from "../../../hooks/useAuth";
import { isAdminRole } from "../../../constants/roles";
import { getIdDocuments } from "../../../services/ActiveApplicationsService";

// The applicant's ID documents (client brief, 30 Nov 2026). Only Admins and the Super Admin see them: the
// server refuses everyone else, so the card only says where they are, and nobody else's page asks for them.
function IdDocumentsCard({ application }) {
  const { user } = useAuth();

  if (!isAdminRole(user?.role)) {
    return (
      <SectionCard title="ID documents">
        <Typography color="text.secondary">The applicant's ID documents are visible to Admins only.</Typography>
      </SectionCard>
    );
  }

  return (
    <SectionCard title="ID documents">
      <SubmittedFiles key={application.id} load={() => getIdDocuments(application.id)} />
    </SectionCard>
  );
}

export default IdDocumentsCard;
