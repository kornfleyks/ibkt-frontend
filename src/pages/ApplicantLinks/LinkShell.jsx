import { Alert, CircularProgress, Stack } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";

// The page around an emailed-link form while it opens: a spinner, or the message for a link that does not work.
export function LinkMessage({ title, loading = false, children }) {
  return (
    <AuthLayout title={title} width={520} brand="ibkt">
      {loading ? (
        <Stack sx={{ alignItems: "center", py: 3 }}>
          <CircularProgress size={26} />
        </Stack>
      ) : (
        <Alert severity="info">{children}</Alert>
      )}
    </AuthLayout>
  );
}

export const INVALID_LINK = "This link does not work any more. Please reply to the email you were sent and we will send you a new one.";
