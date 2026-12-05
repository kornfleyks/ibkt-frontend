import { useParams } from "react-router-dom";
import { Alert, Typography } from "@mui/material";

import PublicForm from "../PublicForm";
import { FORM2, FORM2_QUESTIONS } from "../../constants/forms/applicationForm2";
import { submitLinkForm } from "../../services/ApplicantFlowService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const DEFINITION = { ...FORM2, questions: FORM2_QUESTIONS };

// Form 2 (UK), opened from the emailed link. Shows the name and email from the application, then asks only what is new.
function Form2Page() {
  const { code } = useParams();
  const { state, context } = useLinkContext("form2", code);

  if (state === "loading") return <LinkMessage title="Your adoption details" loading />;
  if (state === "invalid") return <LinkMessage title="Your adoption details">{INVALID_LINK}</LinkMessage>;
  if (context.used) return <LinkMessage title="Thank you">We already have your details, thank you. One of our volunteers will be in touch.</LinkMessage>;

  return (
    <PublicForm
      definition={DEFINITION}
      onSubmit={(answers, website) => submitLinkForm("form2", code, answers, website)}
      context={
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="body2">
            <strong>{context.name}</strong>
            <br />
            {context.email}
          </Typography>
        </Alert>
      }
    />
  );
}

export default Form2Page;
