import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { AI_REVIEW_FIELDS, AI_RUN_STATUS, aiReviewKind } from "../../src/constants/aiReviews.js";
import { HttpError } from "../httpAnswer.js";
import { InputError } from "../database/boardRecords.js";
import { isDatabaseEnabled } from "../database/db.js";
import { mondayDirectRequest } from "../mondayClient.js";
import { logActivity, getItemName } from "../activityLog.js";
import { listTranscripts } from "../screening/transcriptsStore.js";
import { listCalls } from "../screening/callsStore.js";
import { getCat } from "../cats.js";
import { catDetailsForDebrief } from "./matching.js";
import { listCallFiles } from "../screening/routes.js";
import { aiProvider, aiProviderName } from "./provider.js";
import { readApplication, saveReviewFields } from "./applicationFields.js";
import * as runs from "./runsStore.js";
import { recordAiUsage } from "../aiUsage/store.js";
import { listReferenceChecks } from "../referenceChecks/store.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { PRE_ADOPTION_FORM_ID } from "../../src/constants/forms/preAdoptionForm.js";
import { FORM2_FORM_ID } from "../applicantFlow/form2.js";

// AI reviews of an application: run one (the provider proposes values for
// the kind's fields), keep it as a draft, and accept it whole or discard
// it. The provider is interchangeable (provider.js); its output is always
// checked here against AI_REVIEW_KINDS / AI_REVIEW_FIELDS.

const BOARD_ID = ACTIVE_APPLICATIONS.BOARD_ID;
const TEXT_MAX_LENGTH = 10_000;

// What a run reads from the application (kept with the run as its input).
const FORM_KEYS = ["name", "whyAdopt", "adoptionMotivation", "previousCatExperience", "householdInformation", "existingPets", "workSchedule", "country", "city", "linkedCatName"];
const CURRENT_KEYS = ["call1Summary", "call2Summary", "referenceNotes", "aiSummary", "aiMissingInformation", "suggestedQuestions"];

function requireDatabase() {
  if (!isDatabaseEnabled()) throw new HttpError(503, "AI reviews need the app's database, which isn't set up on this server.");
}

function kindOf(kind) {
  const found = aiReviewKind(kind);

  if (!found) throw new InputError("Unknown review.");

  return found;
}

function fieldsOf(kind) {
  return kind.fields.map((key) => ({ key, ...AI_REVIEW_FIELDS[key] }));
}

// A file's bytes from Monday (its public URL is short-lived), for providers
// that read uploaded transcripts.
async function assetBytes(assetId) {
  const data = await mondayDirectRequest(`query ($ids: [ID!]!) { assets(ids: $ids) { public_url } }`, { ids: [String(assetId)] });
  const url = data.assets?.[0]?.public_url;

  if (!url) throw new Error(`No download link for file ${assetId}.`);

  const response = await fetch(url);

  if (!response.ok) throw new Error(`Couldn't download file ${assetId} (${response.status}).`);

  return Buffer.from(await response.arrayBuffer());
}

async function transcriptsFor(applicationId, call) {
  const [texts, files] = await Promise.all([
    listTranscripts(applicationId, call),
    listCallFiles(applicationId, call),
  ]);

  return [
    ...texts.map((text) => ({ source: "text", id: text.id, text: text.text, createdAt: text.createdAt })),
    ...files.map((file) => ({ source: "file", assetId: file.assetId, name: file.name, extension: file.extension, readBytes: () => assetBytes(file.assetId) })),
  ];
}

// Every call of the application with its transcripts, in call order: [{ call, entries }]. Calls 1 and 2 always, then the extra calls.
async function callsWithTranscripts(applicationId) {
  const numbers = [1, 2, ...(await listCalls(applicationId)).map((item) => item.call)];

  return Promise.all(numbers.map(async (call) => ({ call, entries: await transcriptsFor(applicationId, call) })));
}

// The newest accepted debrief of an application, as { output, createdAt }, or null.
export async function latestDebrief(applicationId) {
  const list = await runs.listRuns(BOARD_ID, applicationId);
  const run = list.find((item) => item.kind === "debrief" && item.status === AI_RUN_STATUS.ACCEPTED);

  return run ? { output: run.output, createdAt: run.createdAt } : null;
}

// The cats of an application as the debrief reads them (names of the people around a cat taken out): the cat's own record,
// its documented needs, ideal home and diet.
async function catRecords(application) {
  const ids = (application.linkedCatIds ?? []).slice(0, 4);
  const cats = await Promise.all(ids.map((id) => getCat(String(id)).catch(() => null)));

  return cats.filter(Boolean).map((cat) => ({ name: cat.name, details: catDetailsForDebrief(cat) }));
}

// What the references review and the brief for Mia also read: what each referee answered (the
// references tab's data) and the key answers of Form 2 that are not about identity (the provider takes out
// names and contact details). Never the ID documents.
// Answers about who the referee is: never sent. A phone number typed without a prefix is not found by the redaction, and
// older references from Jotform can hold the referee's name.
const REFEREE_IDENTITY = /\b(your (full )?name|candidate'?s name|phone|telephone|mobile|e-?mail|signature|address)\b/i;

async function referenceInputs(applicationId) {
  const checks = await listReferenceChecks(applicationId);
  const form2 = await getFormAnswers(applicationId, FORM2_FORM_ID);

  return {
    references: checks.map((check) => ({ slot: check.refereeSlot, answers: (check.answers ?? []).filter(({ question }) => !REFEREE_IDENTITY.test(String(question))).map(({ question, answer }) => ({ question, answer })) })),
    form2: form2?.answers ?? null,
  };
}

// The provider's output, checked: exactly the kind's fields, each shaped
// as its type says. Anything else is refused (never saved as a draft).
export function checkOutput(kind, output) {
  if (!output || typeof output !== "object") throw new Error("The AI answered in the wrong shape.");

  const checked = {};

  for (const field of fieldsOf(kind)) {
    const value = output[field.key];

    if (field.type === "table") {
      if (!Array.isArray(value)) throw new Error(`The AI's ${field.label} must be a list.`);

      checked[field.key] = value.slice(0, 60).map((row) =>
        Object.fromEntries(
          field.columns.map((column) => {
            const cell = row?.[column];

            if (typeof cell !== "string" || !cell.trim()) throw new Error(`A row of the ${field.label} has no ${column}.`);

            return [column, cell.trim().slice(0, TEXT_MAX_LENGTH)];
          }),
        ),
      );
      continue;
    }

    if (field.optional && (value === undefined || value === null || value === "")) {
      checked[field.key] = "";
      continue;
    }

    if (field.type === "status") {
      if (!field.options.includes(value)) throw new Error(`The AI's ${field.label} "${value}" isn't one of: ${field.options.join(", ")}.`);
    } else if (field.type === "score") {
      if (!Number.isInteger(value) || value < field.min || value > field.max) throw new Error(`The AI's ${field.label} must be a whole number ${field.min}-${field.max}.`);
    } else if (typeof value !== "string" || !value.trim()) {
      throw new Error(`The AI gave no ${field.label}.`);
    }

    checked[field.key] = typeof value === "string" ? value.trim().slice(0, TEXT_MAX_LENGTH) : value;
  }

  return checked;
}

// Kept with the run for its history: the form and current values, and
// which transcripts were used (a pasted one by id and a short excerpt, so
// deleting it later doesn't leave its full text behind here).
const describeEntries = (entries) => entries.map(({ readBytes, text, ...entry }) => (entry.source === "text" ? { ...entry, characters: text.length, excerpt: text.slice(0, 300) } : entry));

function describeInput(application, calls) {
  return {
    application: Object.fromEntries([...FORM_KEYS, ...CURRENT_KEYS].map((key) => [key, application[key] ?? ""])),
    calls: calls.map(({ call, entries }) => ({ call, transcripts: describeEntries(entries) })),
  };
}

async function log(actor, applicationId, description, raw) {
  const itemName = (await getItemName(applicationId)) || `item ${applicationId}`;

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: BOARD_ID,
    boardName: "Active Applications",
    itemId: applicationId,
    itemName,
    actionType: "Updated",
    description: `${actor.name} ${description} on ${itemName}`,
    fieldChanged: "AI Review",
    raw,
  });
}

export function aiStatus() {
  const provider = aiProvider();

  return { provider: aiProviderName(), available: Boolean(provider) && (provider?.ready?.() ?? true) && isDatabaseEnabled(), mock: aiProviderName() === "mock" };
}

// { draft | null, runs: [...] } - the open draft with its input.
export async function reviewState(applicationId) {
  if (!isDatabaseEnabled()) return { ...aiStatus(), draft: null, runs: [] };

  const list = await runs.listRuns(BOARD_ID, applicationId);
  const open = list.find((run) => run.status === AI_RUN_STATUS.DRAFT);

  return { ...aiStatus(), draft: open ? await runs.getRun(BOARD_ID, applicationId, open.id) : null, runs: list };
}

export async function startReview({ applicationId, kindKey, actor, uploader }) {
  requireDatabase();

  const kind = kindOf(kindKey);
  const provider = aiProvider();

  if (!provider) throw new HttpError(503, `The AI provider "${aiProviderName()}" isn't set up on this server.`);

  const application = await readApplication(applicationId);

  if (!application) throw new HttpError(404, "Application not found.");

  // The debrief reads every call, and needs at least one transcript.
  const calls = kind.debrief ? await callsWithTranscripts(applicationId) : [];

  if (kind.debrief && !calls.some((item) => item.entries.length)) throw new InputError("Add a call transcript first (upload a file or paste the text on the Screening tab).");

  let result;
  const more = kind.references ? await referenceInputs(applicationId) : {};

  if (kindKey === "references_review" && more.references.length === 0) throw new InputError("No referee has sent a reference yet.");

  // The Form 1 answers that the summaries do not carry (which cats, open to others, the 15 to 20 year commitment, the home).
  more.form1 = (await getFormAnswers(applicationId, PRE_ADOPTION_FORM_ID).catch(() => null))?.answers ?? null;

  if (kind.debrief) {
    more.cats = await catRecords(application);
    more.previousDebrief = (await latestDebrief(applicationId))?.output ?? null;
  }

  try {
    result = await provider.review({ kind: kindKey, fields: fieldsOf(kind), inputs: { application, transcripts: [], calls, ...more } });
  } catch (err) {
    console.error("AI review: the provider failed.", err);
    // The mock provider calls no AI service, so it is not counted.
    if (provider.name !== "mock" && !err.public) await recordAiUsage({ provider: provider.name, model: provider.model, ok: false, error: err.message });
    if (err.public) throw new HttpError(err.status, err.message);
    throw new HttpError(502, `The AI couldn't do the ${kind.label.toLowerCase()}. Try again in a moment.`);
  }

  if (provider.name !== "mock") await recordAiUsage({ provider: provider.name, model: result.model, usage: result.usage });

  let output;

  try {
    output = checkOutput(kind, result.output);
  } catch (err) {
    console.error("AI review: unusable answer.", err.message);
    throw new HttpError(502, `The AI's answer couldn't be used (${err.message}). Try again.`);
  }

  // A review kept only as a run (the brief for Mia) is accepted at once and leaves any open draft alone.
  const make = kind.keepOnly ? runs.createAccepted : runs.createDraft;
  const run = await make({
    boardId: BOARD_ID,
    applicationId,
    kind: kindKey,
    provider: provider.name,
    model: result.model,
    input: { ...describeInput(application, calls), ...(more.references ? { references: more.references.length } : {}), ...(kind.debrief ? { updatesVersion: Boolean(more.previousDebrief) } : {}) },
    output,
    by: uploader,
  });

  log(actor, applicationId, `ran the AI ${kind.label.toLowerCase()}${kind.keepOnly ? "" : " (draft)"}`, { runId: run.id, kind: kindKey, provider: provider.name });

  return run;
}

// Saves the whole draft into the application. Answers { run, values }.
export async function acceptReview({ applicationId, runId, actor }) {
  requireDatabase();

  const run = await runs.getRun(BOARD_ID, applicationId, runId);

  if (!run) throw new HttpError(404, "That AI review isn't on this application.");
  if (run.status !== AI_RUN_STATUS.DRAFT) throw new HttpError(409, `That AI review is already ${run.status}.`);

  // Checked again: the output may predate a change to the field rules.
  const kind = kindOf(run.kind);
  const values = checkOutput(kind, run.output);
  const decided = await runs.decide({ boardId: BOARD_ID, applicationId, runId, status: AI_RUN_STATUS.ACCEPTED, by: actor });

  if (!decided) throw new HttpError(409, "That AI review was just decided by someone else.");

  let saved;

  try {
    saved = kind.noSave ? null : await saveReviewFields(actor, applicationId, values);
  } catch (err) {
    // Put the draft back so it can be accepted again once the save works.
    await runs.reopen(runId).catch((reopenErr) => console.error("AI review: couldn't reopen the draft.", reopenErr.message));
    throw err;
  }

  log(actor, applicationId, `accepted the AI ${kind.label.toLowerCase()}`, { runId, kind: run.kind });

  return { run: decided, values: saved ?? values };
}

export async function discardReview({ applicationId, runId, actor }) {
  requireDatabase();

  const run = await runs.decide({ boardId: BOARD_ID, applicationId, runId, status: AI_RUN_STATUS.DISCARDED, by: actor });

  if (!run) throw new HttpError(409, "That AI review isn't an open draft any more.");

  log(actor, applicationId, `discarded the AI ${kindOf(run.kind).label.toLowerCase()}`, { runId, kind: run.kind });

  return { run };
}

export async function getReview(applicationId, runId) {
  requireDatabase();

  const run = await runs.getRun(BOARD_ID, applicationId, runId);

  if (!run) throw new HttpError(404, "That AI review isn't on this application.");

  return { run };
}
