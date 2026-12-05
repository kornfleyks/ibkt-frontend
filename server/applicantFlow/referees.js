// The referees of an application. The record keeps each one as the text "Name, phone, email" in Referee 1 to 3
// (the second form writes them, volunteers can correct them, server/jotform/secondStage/formValues.js).

const EMAIL = /[^\s,;<>]+@[^\s,;<>]+\.[^\s,;<>]+/;

// [{ slot, name, phone, email, text }] for the referees that are filled in.
export function refereesOf(application) {
  return [1, 2, 3]
    .map((slot) => {
      const text = String(application[`referee${slot}`] ?? "").trim();
      const email = EMAIL.exec(text)?.[0] ?? "";
      const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
      const phone = parts.slice(1).find((part) => part !== email && part.replace(/\D/g, "").length >= 6) ?? "";

      return { slot, name: parts[0] && parts[0] !== email ? parts[0] : "", phone, email, text };
    })
    .filter((referee) => referee.text);
}
