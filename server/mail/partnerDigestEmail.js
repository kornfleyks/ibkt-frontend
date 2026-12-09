import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { appLink } from "./rescuerEmails.js";
import { subjectFor, taskBlock } from "../partnerDigest/rules.js";

// The daily list for a Rescue Partner (client brief, 8 Dec 2026; docs/partner-daily-email.md): a short task list and the news, only on
// a day when there is something in it. Cat names only, no private details. The wording is IBKT's, with the team signature.
//   tasks  [{ title, line, dueDate, state, path, buttonLabel }], already in the order of the email (rules.js orderTasks)
//   news   [{ text }]

const HEADINGS = { overdue: "Overdue", soon: "Due soon", todo: "To do" };

// The subject, HTML and text of the email, for the links of this server. Throws when APP_BASE_URL is not set.
export function partnerDigestContent({ firstName, tasks, news }) {
  const blocks = [];

  for (const state of ["overdue", "soon", "todo"]) {
    const group = tasks.filter((task) => task.state === state);

    if (group.length === 0) continue;

    blocks.push({ heading: HEADINGS[state] });
    for (const task of group) blocks.push(taskBlock(task, appLink(task.path)));
  }

  if (news.length > 0) {
    blocks.push({ heading: "News" });
    for (const item of news) blocks.push({ title: item.text, lines: [] });
  }

  const intro = tasks.length > 0 ? "Here is what is open for your cats today." : "Here is today's news about your cats. There is nothing for you to do.";

  return {
    subject: subjectFor({ taskCount: tasks.length, newsCount: news.length }),
    ...ibktEmail({
      paragraphs: [`Hi ${emailName(firstName)},`, intro],
      blocks,
      button: { label: "Open Oriel", url: appLink("/rescuer/cats") },
    }),
  };
}

// Sends the list. Resolves to { status, error? } and never throws; the send is filed on the Activity Log like the other emails.
export async function sendPartnerDigestEmail({ rescuerId, email, firstName, tasks, news }) {
  let content;

  try {
    content = partnerDigestContent({ firstName, tasks, news });
  } catch (err) {
    return { status: "failed", error: err.message };
  }

  return sendOrLog(
    "partner_daily_list",
    "Rescue Partner daily list email",
    { to: email, subject: content.subject, text: content.text, html: content.html },
    { userName: emailName(firstName), target: { boardId: "rescuers", boardName: "Rescue Partners", itemId: String(rescuerId) } },
  );
}
