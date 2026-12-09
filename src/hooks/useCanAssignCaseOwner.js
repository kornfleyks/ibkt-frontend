import { useEffect, useState } from "react";
import useAuth from "./useAuth";
import { getCaseOwnerAssignerRoles } from "../services/AppSettingsService";
import { roleSatisfies } from "../constants/roles";

// UI gate only - the server re-checks the same CASE_OWNER_ASSIGNER_ROLES
// setting on every assignment, so this just decides whether to show the
// picker. False until the setting has loaded. A Super Admin counts wherever
// Admin is listed (roleSatisfies), as on the server.
function useCanAssignCaseOwner() {
  const { user } = useAuth();
  const [assignerRoles, setAssignerRoles] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getCaseOwnerAssignerRoles().then((roles) => {
      if (!cancelled) {
        setAssignerRoles(roles);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return Boolean(user && assignerRoles && roleSatisfies(assignerRoles, user.role));
}

export default useCanAssignCaseOwner;
