// A stand-in for a real AI while the provider is being chosen: it makes
// predictable, clearly marked sample values from the inputs with simple
// rules, so the whole flow (drafts, accept, history) can be tried. Nothing
// is sent anywhere. Every text starts with "[Mock AI]". Like the real AI, it
// gives no score, no recommendation and no next action.

export const name = "mock";

const MARK = "[Mock AI]";

const FORM_QUESTIONS = {
  whyAdopt: { label: "why they want to adopt", question: "What made you decide to adopt a cat now?" },
  previousCatExperience: { label: "previous cat experience", question: "Have you looked after a cat before, and for how long?" },
  householdInformation: { label: "household", question: "Who lives in your home, and how do they feel about a cat?" },
  existingPets: { label: "existing pets", question: "Do you have other pets, and how would you introduce them?" },
  workSchedule: { label: "work schedule", question: "How many hours a day would the cat be alone?" },
  adoptionMotivation: { label: "motivation", question: "What are you hoping a cat will bring to your home?" },
};

function excerpt(text, length = 160) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();

  return clean.length > length ? `${clean.slice(0, length).trimEnd()}...` : clean;
}

function missingAnswers(application) {
  return Object.keys(FORM_QUESTIONS).filter((key) => !String(application[key] ?? "").trim());
}

const textOf = (entries) =>
  entries
    .filter((entry) => entry.source === "text")
    .map((entry) => entry.text)
    .join("\n\n");

export async function review({ kind, fields, inputs }) {
  const { application, calls = [] } = inputs;
  const missing = missingAnswers(application);
  const text = calls.map((item) => textOf(item.entries)).filter(Boolean).join("\n\n");
  const unreadFiles = calls.flatMap((item) => item.entries.filter((entry) => entry.source === "file").map((file) => file.name));
  const fileNote = unreadFiles.length ? ` The mock does not open files; ${unreadFiles.length} uploaded file(s) not read: ${unreadFiles.join(", ")}.` : "";
  const values = {
    aiSummary: `${MARK} Applicant ${application.name || ""} says: "${excerpt(application.whyAdopt) || "no reason given"}". Household: ${excerpt(application.householdInformation, 80) || "not given"}.`,
    aiMissingInformation: missing.length ? `${MARK} Not answered: ${missing.map((key) => FORM_QUESTIONS[key].label).join(", ")}.` : `${MARK} All form questions answered.`,
    suggestedQuestions: `${MARK}\n${(missing.length ? missing : Object.keys(FORM_QUESTIONS).slice(0, 3)).map((key, index) => `${index + 1}. ${FORM_QUESTIONS[key].question}`).join("\n")}`,
    referenceNotes: `${MARK} Sample reference summary: ${(inputs.references ?? []).length} referee(s) answered.`,
    decisionBrief: `${MARK} Sample brief for ${application.name || "the applicant"}: ${(inputs.references ?? []).length} reference(s) received. Open points: none checked by the mock.`,
    debriefCallNarrative: `${MARK} Call debrief\n${text ? `The call notes start: "${excerpt(text, 220)}"` : "No pasted transcript to write from."}${fileNote}`,
    debriefNextSteps: "No next steps were recorded.",
    debriefChanges: inputs.previousDebrief ? `${MARK} Changed: sample.\nClarified: sample.\nStill open: sample.` : "",
  };

  const output = {};

  for (const field of fields) {
    if (field.type === "table") {
      output[field.key] =
        field.key === "debriefOutstanding" && missing.length
          ? [{ topic: `${MARK} Application form`, detail: `Not answered: ${missing.map((key) => FORM_QUESTIONS[key].label).join(", ")}.` }]
          : [];
    } else output[field.key] = values[field.key] ?? `${MARK} ${field.label}`;
  }

  return { model: "mock-1", output };
}

// The sample shortlist: the first three candidates, each clearly marked. Nothing is sent anywhere.
export async function shortlist({ cats }) {
  return {
    model: "mock-1",
    output: {
      shortlist: cats.slice(0, 3).map((cat) => ({ catId: String(cat.id), reason: `${MARK} Sample suggestion: ${cat.name} is one of the cats ready for a home.`, watchOut: "" })),
      note: `${MARK} The mock suggests the first cats on the list. Connect Claude for real suggestions.`,
    },
  };
}
