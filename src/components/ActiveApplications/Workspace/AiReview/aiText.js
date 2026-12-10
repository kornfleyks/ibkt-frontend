import { AI_REVIEW_FIELDS, AI_RUN_STATUS, aiReviewKind } from "../../../../constants/aiReviews";

export function kindLabel(kind) {
  return aiReviewKind(kind)?.label ?? kind;
}

export function fieldLabel(key) {
  return AI_REVIEW_FIELDS[key]?.label ?? key;
}

export const RUN_STATUS_TEXT = {
  [AI_RUN_STATUS.DRAFT]: { label: "Draft", color: "info" },
  [AI_RUN_STATUS.ACCEPTED]: { label: "Accepted", color: "success" },
  [AI_RUN_STATUS.DISCARDED]: { label: "Discarded", color: "default" },
  [AI_RUN_STATUS.SUPERSEDED]: { label: "Replaced by a newer run", color: "default" },
};

// A value as shown in the dialogs ("Not set" for empty). A table (an array of rows) is shown one row per line.
export function shownValue(value) {
  if (value === null || value === undefined || value === "") return "Not set";

  if (Array.isArray(value)) {
    return value.map((row) => (row && typeof row === "object" ? Object.values(row).join(": ") : String(row))).join("\n");
  }

  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
