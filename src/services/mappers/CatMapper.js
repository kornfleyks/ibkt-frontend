import { CATS } from "../../constants/boards/cats";

export function mapCat(item) {
  const columns = Object.fromEntries(
    item.column_values.map((column) => [column.id, column]),
  );

  return {
    id: item.id,
    name: item.name,
    createdAt: item.created_at ? new Date(item.created_at) : null,
    status: columns[CATS.COLUMNS.STATUS]?.text || "N/A",
    gender: columns[CATS.COLUMNS.GENDER]?.text || "N/A",
    breed: columns[CATS.COLUMNS.BREED]?.text || "N/A",
    colour: columns[CATS.COLUMNS.COLOUR]?.text || "N/A",
    energyLevel: columns[CATS.COLUMNS.ENERGY_LEVEL]?.text || "N/A",
    lapCat: columns[CATS.COLUMNS.LAP_CAT]?.text || "Unknown",
    childFriendly: columns[CATS.COLUMNS.CHILD_FRIENDLY]?.text || "Unknown",
    catFriendly: columns[CATS.COLUMNS.CAT_FRIENDLY]?.text || "Unknown",
    dogFriendly: columns[CATS.COLUMNS.DOG_FRIENDLY]?.text || "Unknown",
    indoorOnly: columns[CATS.COLUMNS.INDOOR_ONLY]?.text || "N/A",
    personalitySummary: columns[CATS.COLUMNS.PERSONALITY_SUMMARY]?.text ?? "",
    vaccinated: columns[CATS.COLUMNS.VACCINATED]?.text || "No",
    sterilized: columns[CATS.COLUMNS.NEUTERED]?.text || "No",
    felvStatus: columns[CATS.COLUMNS.FELV_STATUS]?.text || "Not Tested Yet",
    fivStatus: columns[CATS.COLUMNS.FIV_STATUS]?.text || "Not Tested Yet",
    medicationRequired:
      columns[CATS.COLUMNS.MEDICATION_REQUIRED]?.text === "Yes",
    passportComplete: getCheckboxValue(columns[CATS.COLUMNS.PASSPORT_COMPLETE]),
    microchipNumber: columns[CATS.COLUMNS.MICROCHIP_NUMBER]?.text || "N/A",
    dateOfBirth: columns[CATS.COLUMNS.DATE_OF_BIRTH]?.text ?? "",
    catCode: columns[CATS.COLUMNS.CAT_CODE]?.text ?? "",
    listedBeforeOriel: getCheckboxValue(columns[CATS.COLUMNS.LISTED_BEFORE_ORIEL]),
    dateIntoFoster: columns[CATS.COLUMNS.DATE_INTO_FOSTER]?.text ?? "",
    microchipImplantDate: columns[CATS.COLUMNS.MICROCHIP_IMPLANT_DATE]?.text ?? "",
    firstTricat: columns[CATS.COLUMNS.FIRST_TRICAT]?.text ?? "",
    boosterTricat: columns[CATS.COLUMNS.BOOSTER_TRICAT]?.text ?? "",
    rabiesVaccination: columns[CATS.COLUMNS.RABIES_VACCINATION]?.text ?? "",
    lastDewormed: columns[CATS.COLUMNS.LAST_DEWORMED]?.text ?? "",
    adoptionReady: columns[CATS.COLUMNS.ADOPTION_READY]?.text || "N/A",
    age: columns[CATS.COLUMNS.AGE]?.text || "N/A",
    rescuer: columns[CATS.COLUMNS.LINKED_RESCUER]?.display_value || "N/A",
    rescuerId: columns[CATS.COLUMNS.LINKED_RESCUER]?.linked_items?.[0]?.id ?? null,
    linkedFoster: columns[CATS.COLUMNS.LINKED_FOSTER]?.display_value || "",
    linkedFosterId: columns[CATS.COLUMNS.LINKED_FOSTER]?.linked_items?.[0]?.id ?? null,
    foster: columns[CATS.COLUMNS.FOSTER_CONTACT]?.text ?? "",
    passportFile: getFileValues(columns[CATS.COLUMNS.PASSPORT_FILE]),
    medicalDocuments: getFileValues(columns[CATS.COLUMNS.MEDICAL_DOCUMENTS]),
    photos: getFileValues(columns[CATS.COLUMNS.PHOTOS]),
    videos: getFileValues(columns[CATS.COLUMNS.VIDEOS]),
    linkedAdopterId:
      columns[CATS.COLUMNS.LINKED_ADOPTER_2]?.linked_items?.[0]?.id ?? null,
    bondedWith: columns[CATS.COLUMNS.BONDED_WITH]?.display_value || "",
    bondedWithIds:
      columns[CATS.COLUMNS.BONDED_WITH]?.linked_items?.map((item) => item.id) ?? [],
  };
}

function getCheckboxValue(column) {
  if (!column?.value) {
    return false;
  }

  try {
    return JSON.parse(column.value).checked;
  } catch {
    return false;
  }
}

// Multi-file columns report all their files' URLs as a single comma-space
// separated string on `text`, in the same order as `value.files` - there's
// no per-file URL anywhere else on the column_values response.
function getFileValues(column) {
  if (!column?.value) {
    return [];
  }

  try {
    const files = JSON.parse(column.value).files ?? [];

    if (files.length === 0) {
      return [];
    }

    const urls = (column.text || "").split(", ");

    return files.map((file, index) => ({
      name: file.name,
      assetId: file.assetId,
      url: urls[index] ?? null,
    }));
  } catch {
    return [];
  }
}
