import { useParams } from "react-router-dom";
import { Alert, Typography } from "@mui/material";

import PublicForm from "../PublicForm";
import { FORM2, FORM2_QUESTIONS } from "../../constants/forms/applicationForm2";
import { UAE_FORM2, UAE_FORM2_QUESTIONS } from "../../constants/forms/uaeForm2";
import { submitLinkForm } from "../../services/ApplicantFlowService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const UK_DEFINITION = { ...FORM2, questions: FORM2_QUESTIONS };
const UAE_DEFINITION = { ...UAE_FORM2, questions: UAE_FORM2_QUESTIONS };

// Form 2, opened from the emailed link. Shows the name and email from the application, then asks only what is new. The server says
// which version: the UK one, or the UAE one with the adoption agreement (chosen from the applicant's country).
function Form2Page() {
  const { code } = useParams();
  const { state, context } = useLinkContext("form2", code);

  if (state === "loading") return <LinkMessage title="Your adoption details" loading />;
  if (state === "invalid") return <LinkMessage title="Your adoption details">{INVALID_LINK}</LinkMessage>;
  if (context.used) return <LinkMessage title="Thank you">We already have your details, thank you. One of our volunteers will be in touch.</LinkMessage>;

  return (
    <PublicForm
      definition={context.version === "uae" ? UAE_DEFINITION : UK_DEFINITION}
      initialAnswers={{ isRenter: Boolean(context.renter) }}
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
