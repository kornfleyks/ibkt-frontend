import { COUNTRIES, dialCodeOf } from "../constants/countries";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function countryNameOf(code) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

// [{ code, dialCode, name }] sorted by name, for the country picker.
export const COUNTRY_OPTIONS = COUNTRIES
  .map(([code, dialCode]) => ({ code, dialCode, name: countryNameOf(code) }))
  .sort((a, b) => a.name.localeCompare(b.name));

// A saved phone ({ number: "+306912345678", country: "GR" }) as the form's
// { number (national), country }. The server always saves "+<dial><number>";
// anything else (e.g. typed straight into Monday) is shown as it is.
export function toPhoneForm(phone) {
  const country = phone?.country ?? "";
  const number = phone?.number ?? "";
  const prefix = `+${dialCodeOf(country) ?? ""}`;

  return {
    country,
    number: country && number.startsWith(prefix) ? number.slice(prefix.length) : number,
  };
}

// The form's { country, number } for a phone number typed as text, for example
// "+44 7537 175751" from the Wix form. A number with a dialling code gets its
// country (GB or US for the codes shared by several countries); any other
// number is kept as typed with the country GB, as the forms start.
export function phoneFromText(text) {
  const value = String(text ?? "").trim();
  const digits = value.replace(/[^\d]/g, "");

  if (!value.startsWith("+") || !digits) return { country: "GB", number: value };

  const longest = Math.max(0, ...COUNTRIES.filter(([, dial]) => digits.startsWith(dial)).map(([, dial]) => dial.length));
  const matches = COUNTRIES.filter(([, dial]) => dial.length === longest && digits.startsWith(dial));

  if (matches.length === 0) return { country: "GB", number: value };

  const [country, dial] = matches.find(([code]) => code === "GB") ?? matches.find(([code]) => code === "US") ?? matches[0];

  return { country, number: digits.slice(dial.length) };
}

// "+30 6912345678" for display, or "" when there's no number.
export function formatPhone(phone) {
  const { country, number } = toPhoneForm(phone);
  const dialCode = dialCodeOf(country);

  if (!number) {
    return "";
  }

  return dialCode ? `+${dialCode} ${number}` : number;
}

// "tel:+306912345678" for a click-to-call link, or null when there's no number.
export function telHref(phone) {
  const formatted = formatPhone(phone);

  return formatted ? `tel:${formatted.replace(/[^\d+]/g, "")}` : null;
}
