import { serverGet } from "./MondayService";

// Which login belongs to a Rescuers or Fosters record (server/people.js), read once and kept for the session.
let boardLinks = null;

export function getBoardLinks() {
  boardLinks ??= serverGet("/api/people/board-links").catch((err) => {
    boardLinks = null;
    throw err;
  });

  return boardLinks;
}
