import { useState } from "react";
import { Button, MenuItem, Stack, TextField } from "@mui/material";

import { DOCUMENT_TYPES, PORTAL_FILE_RULES } from "../../../constants/rescuerPortal";

// Adding a document: the type is chosen first (Passport pages, Vet report or Other document), then the file. The type decides
// where the file is kept: `onChoose(kind, fileList)` gets the kind of the cat's files ("passportFile" or "medicalDocuments").
function DocumentPicker({ onChoose, disabled = false, label = "Add document" }) {
  const [type, setType] = useState(DOCUMENT_TYPES[0].value);
  const chosen = DOCUMENT_TYPES.find((item) => item.value === type);
  const rule = PORTAL_FILE_RULES[chosen.kind];

  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" } }}>
      <TextField select size="small" label="Document type" value={type} disabled={disabled} onChange={(event) => setType(event.target.value)} sx={{ minWidth: 200 }}>
        {DOCUMENT_TYPES.map((item) => (
          <MenuItem key={item.value} value={item.value}>
            {item.label}
          </MenuItem>
        ))}
      </TextField>

      <Button component="label" variant="outlined" size="small" disabled={disabled}>
        {label}
        <input
          type="file"
          hidden
          multiple
          accept={rule.accept}
          onChange={(event) => {
            onChoose(chosen.kind, event.target.files);
            event.target.value = "";
          }}
        />
      </Button>
    </Stack>
  );
}

export default DocumentPicker;
