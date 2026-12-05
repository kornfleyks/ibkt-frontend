import { useEffect, useState } from "react";
import { Stack, Typography } from "@mui/material";

import SectionCard from "../../Common/SectionCard";
import InfoRow from "../../Common/InfoRow";
import useDateFormat from "../../../hooks/useDateFormat";
import { FORM2_QUESTIONS } from "../../../constants/forms/applicationForm2";
import { getForm2Answers } from "../../../services/ApplicantFlowService";

const LABEL_WIDTH = 260;

// One answer as text.
function answerText(question, value) {
  if (question.type === "phone") return value?.number ? `${value.country ? `(${value.country}) ` : ""}${value.number}` : "";
  if (Array.isArray(value)) return value.join(", ");

  return String(value ?? "");
}

// What the applicant answered in Form 2 (the second form). Nothing shows until they have sent it. The ID files are
// not here: they are in the "ID documents" card, for Admins only.
function Form2AnswersCard({ application }) {
  const { formatDate } = useDateFormat();
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getForm2Answers(application.id)
      .then((data) => !cancelled && setSaved(data))
      .catch((err) => console.error("Failed to load the Form 2 answers:", err));

    return () => {
      cancelled = true;
    };
  }, [application.id]);

  if (!saved?.answers) return null;

  const rows = FORM2_QUESTIONS.filter((question) => question.type !== "note" && saved.answers[question.key]).map((question) => [question, answerText(question, saved.answers[question.key])]).filter(([, text]) => text.trim());

  return (
    <SectionCard title="Form 2 answers">
      <Stack spacing={0.5}>
        <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
          Sent by the applicant on {formatDate(saved.createdAt)}. {saved.answers.filesReceived ?? 0} file(s) received.
        </Typography>

        {rows.map(([question, text]) => (
          <InfoRow key={question.key} labelWidth={LABEL_WIDTH} label={question.label} value={text} />
        ))}
      </Stack>
    </SectionCard>
  );
}

export default Form2AnswersCard;
