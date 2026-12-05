import { useParams } from "react-router-dom";
import { Alert, Typography } from "@mui/material";

import PublicForm from "../PublicForm";
import { REFEREE, REFEREE_QUESTIONS } from "../../constants/forms/applicationForm2";
import { submitLinkForm } from "../../services/ApplicantFlowService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const DEFINITION = { ...REFEREE, questions: REFEREE_QUESTIONS };

// A referee's reference, opened from the emailed link. The applicant's name comes from the link.
function ReferencePage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("reference", code);

  if (state === "loading") return <LinkMessage title="A reference" loading />;
  if (state === "invalid") return <LinkMessage title="A reference">{INVALID_LINK}</LinkMessage>;
  if (context.used) return <LinkMessage title="Thank you">We already have your reference, thank you.</LinkMessage>;

  return (
    <PublicForm
      definition={DEFINITION}
      onSubmit={(answers, website) => submitLinkForm("reference", code, answers, website)}
      context={
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="body2">
            {context.refereeName ? `Hi ${context.refereeName.split(" ")[0]}. ` : ""}
            Thank you for giving a reference for <strong>{context.applicantName}</strong>, who has applied to adopt a rescue cat from Itty Bitty Kitty Tails. Please answer honestly. It takes about 5 minutes.
          </Typography>
        </Alert>
      }
    />
  );
}

export default ReferencePage;
