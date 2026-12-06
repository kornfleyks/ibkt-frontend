import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Link } from "@mui/material";

import useAuth from "../../../hooks/useAuth";
import { canAccessPath } from "../../../utils/navigationAccess";
import { getBoardLinks } from "../../../services/PeopleService";

// A person's name that opens their card. Give one of:
//   userId     a login: Admin, Volunteer or any staff member (the Users page)
//   rescuerId  a Rescuers record, as a cat holds it (the Rescuers page)
//   fosterId   a Fosters record, as a cat holds it (the Fosters page)
// Those pages are for Admins, so for anyone else, and when the person has no login, the name stays plain text. Do not use it
// inside a card that is already a link: a link cannot sit inside a link.
function PersonLink({ userId, rescuerId, fosterId, children }) {
  const { user } = useAuth();
  const [loginId, setLoginId] = useState(userId ? String(userId) : null);
  const boardKind = rescuerId ? "rescuers" : fosterId ? "fosters" : null;
  const boardId = rescuerId ?? fosterId;
  const path = userId ? "/users" : rescuerId ? "/rescuers" : fosterId ? "/fosters" : null;
  const allowed = Boolean(path) && canAccessPath(path, user);

  useEffect(() => {
    if (!allowed || !boardKind) return undefined;

    let cancelled = false;

    getBoardLinks()
      .then((links) => !cancelled && setLoginId(links[boardKind]?.[String(boardId)] ?? null))
      .catch(() => !cancelled && setLoginId(null));

    return () => {
      cancelled = true;
    };
  }, [allowed, boardKind, boardId]);

  const target = userId ? String(userId) : loginId;

  if (!allowed || !target) return children;

  return (
    <Link component={RouterLink} to={`${path}?user=${target}`} underline="hover">
      {children}
    </Link>
  );
}

export default PersonLink;
