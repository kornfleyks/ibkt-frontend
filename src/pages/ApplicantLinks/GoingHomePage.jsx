import { useParams } from "react-router-dom";
import { Alert, Typography } from "@mui/material";

import PublicForm from "../PublicForm";
import { GOING_HOME_FORM } from "../../constants/goingHome";
import { submitFosterList } from "../../services/GoingHomeService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

// The going-home list for a foster, opened from the emailed link (client brief, 30 Nov 2026, Form D). The Rescue Partner
// checks the answers afterwards. Until the Rescue Partner confirms it, the foster can open the link again and send new answers.
function GoingHomePage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("going-home", code);

  if (state === "loading") return <LinkMessage title="Going-home list" loading />;
  if (state === "invalid") return <LinkMessage title="Going-home list">{INVALID_LINK}</LinkMessage>;
  if (context.locked) return <LinkMessage title="Thank you">The list is already with IBKT. Thank you for all you did for {context.catName}.</LinkMessage>;

  return (
    <PublicForm
      definition={GOING_HOME_FORM}
      initialAnswers={context.answers}
      onSubmit={(answers, website) => submitFosterList(code, answers, website)}
      context={
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="body2">
            {context.fosterName ? `Hi ${context.fosterName.split(" ")[0]}. ` : ""}
            Tell us what {context.catName} likes. The new family will use your answers as a shopping list for the first day, so the more exact, the better.
          </Typography>
        </Alert>
      }
    />
  );
}

export default GoingHomePage;
