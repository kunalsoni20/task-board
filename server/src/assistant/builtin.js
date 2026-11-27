// Built-in assistant: answers common questions about one project WITHOUT any AI service or API key.
//
// How it works: it looks for keywords in the question ("overdue", "due", "unassigned"...),
// decides what the user is asking for, and builds the answer from the project snapshot.
// It is ordinary code, not an AI model, so it only understands the kinds of question
// listed in HELP below. When an API key is configured, routes/ai.js uses Claude instead.
//
// A question has two parts that can be combined:
//   - WHO it is about: me, a named member, unassigned tasks, or everybody.
//   - WHAT is asked:   overdue, due soon, high priority, a status, or simply the open tasks.
// So "my overdue tasks" and "Rahul's high priority tasks" both work.

const STATUS_LABEL = { todo: 'To Do', in_progress: 'In Progress', done: 'Done' };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const daysBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 86400000);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Join lines into a list, cutting very long lists short.
function lines(items, max = 15) {
  if (items.length <= max) return items.join('\n');
  return [...items.slice(0, max), `...and ${items.length - max} more.`].join('\n');
}

const HELP = `I can answer questions like:
- Give me a summary of the project.
- Which tasks are overdue?
- What is due today? (or this week, or in the next 10 days)
- What should I work on? (your open tasks, most important first)
- What is Rahul working on? (any member's name)
- Which tasks are unassigned?
- Which high priority tasks are not done?
- What is in progress? (or to do, or done)
- Who has the most open tasks?
- Find the task about navbar. (any word from a task title)`;

// Words that are too common to identify a task by its title.
const COMMON = new Set([
  'the', 'and', 'for', 'with', 'from', 'what', 'which', 'where', 'when', 'who', 'how', 'why',
  'are', 'was', 'has', 'have', 'does', 'did', 'can', 'you', 'that', 'this', 'there', 'any', 'all',
  'task', 'tasks', 'project', 'find', 'show', 'tell', 'give', 'list', 'about', 'search', 'please',
  'today', 'tomorrow', 'week', 'status', 'called', 'named', 'titled', 'title', 'one', 'our', 'get',
]);

// "Fix the navbar!" -> ['fix', 'the', 'navbar']
const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Most important first: high priority before low, then the nearest due date.
// Tasks without a due date go last within their priority.
function byImportance(a, b) {
  const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (rank !== 0) return rank;
  return (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31');
}
const byDueDate = (a, b) => a.due_date.localeCompare(b.due_date);

// The due date of a task in words, for example "due 2026-03-01 (in 3 days)".
function dueText(task, today) {
  if (!task.due_date) return 'no due date';
  if (task.status === 'done') return `due ${task.due_date}`;
  const days = daysBetween(today, task.due_date);
  if (days < 0) return `due ${task.due_date} (${plural(-days, 'day')} overdue)`;
  if (days === 0) return `due ${task.due_date} (today)`;
  return `due ${task.due_date} (in ${plural(days, 'day')})`;
}

// One task as one line of a list.
function taskLine(task, today) {
  return `- ${task.title} (${STATUS_LABEL[task.status]}, ${task.priority} priority, ` +
    `${task.assignee_name || 'unassigned'}, ${dueText(task, today)})`;
}

// Everything about one task, used when the question names a single task.
function describeTask(task, today) {
  return [
    task.title,
    `Status: ${STATUS_LABEL[task.status]}. Priority: ${task.priority}. Assignee: ${task.assignee_name || 'nobody yet'}.`,
    `${dueText(task, today).replace(/^./, (c) => c.toUpperCase())}. ${plural(task.comment_count, 'comment')}.`,
  ].join('\n');
}

// WHO is the question about? Returns null when it is about the whole project.
// "who" is the text added to the answer, "match" picks that person's tasks.
function findScope(q, members, user) {
  if (/\bmy\b|\bmine\b|assigned to me|\bfor me\b|should i\b|can i\b|do i\b|am i\b/.test(q)) {
    return { who: ' assigned to you', match: (t) => t.assignee_id === user.id };
  }
  if (/unassigned|not assigned|no assignee|nobody|no one|without an? (assignee|owner)/.test(q)) {
    return { who: ' with no assignee', match: (t) => t.assignee_id === null };
  }
  // A member mentioned by first name, last name or both.
  const words = wordsOf(q);
  const named = members.filter((m) => wordsOf(m.name).some((part) => part.length >= 3 && words.includes(part)));
  if (named.length) {
    const ids = named.map((m) => m.id);
    return { who: ` assigned to ${named.map((m) => m.name).join(' or ')}`, match: (t) => ids.includes(t.assignee_id) };
  }
  return null;
}

// How many days ahead a "due" question looks. Returns null when it is not a "due" question.
function dueWindow(q) {
  const timeWord = /today|tomorrow|this week|next week|\d+\s*(day|week)/.test(q);
  const asksDue = /\bdue\b|deadline|upcoming|coming up/.test(q) || (timeWord && /\btasks?\b/.test(q));
  // "What should I work on today?" is about priorities, not about due dates.
  if (!asksDue || /work on|should i|focus/.test(q)) return null;

  const number = q.match(/(\d+)\s*(day|week)/);
  if (number) return Math.min(Number(number[1]) * (number[2] === 'week' ? 7 : 1), 365);
  if (/today/.test(q)) return 0;
  if (/tomorrow/.test(q)) return 1;
  if (/month/.test(q)) return 30;
  return 7; // "this week", "next week", "upcoming" and plain "due"
}

// Project overview: progress, counts per status and the things that need attention.
function summary(snapshot) {
  const { project, members, tasks, today } = snapshot;
  if (!tasks.length) return `${project.name} has no tasks yet. It has ${plural(members.length, 'member')}.`;
  const count = (status) => tasks.filter((t) => t.status === status).length;
  const done = count('done');
  const open = tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.due_date && t.due_date < today).length;
  const unassigned = open.filter((t) => t.assignee_id === null).length;
  return [
    `${project.name}: ${done} of ${plural(tasks.length, 'task')} done (${Math.round((done / tasks.length) * 100)}%).`,
    `To Do: ${count('todo')}, In Progress: ${count('in_progress')}, Done: ${done}.`,
    `${plural(members.length, 'member')}. Open tasks: ${overdue} overdue, ${unassigned} unassigned.`,
  ].join('\n');
}

// Open tasks per member, the busiest member first.
function workload(snapshot) {
  const { members, tasks, today } = snapshot;
  const open = tasks.filter((t) => t.status !== 'done');
  if (!open.length) return 'There are no open tasks, so nobody has any work waiting.';
  const rows = members
    .map((m) => {
      const own = open.filter((t) => t.assignee_id === m.id);
      return {
        name: m.name,
        open: own.length,
        high: own.filter((t) => t.priority === 'high').length,
        overdue: own.filter((t) => t.due_date && t.due_date < today).length,
      };
    })
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  const out = ['Open tasks per member:'];
  out.push(lines(rows.map((r) => `- ${r.name}: ${r.open} open (${r.high} high priority, ${r.overdue} overdue)`)));
  const unassigned = open.filter((t) => t.assignee_id === null).length;
  if (unassigned) out.push(`- Unassigned: ${unassigned} open`);

  const top = rows.filter((r) => r.open === rows[0].open && r.open > 0);
  if (top.length === 1) out.push(`${top[0].name} has the most open tasks.`);
  else if (top.length > 1) out.push(`${top.map((r) => r.name).join(' and ')} have the most open tasks (${top[0].open} each).`);
  return out.join('\n');
}

// Find tasks whose title shares a meaningful word with the question.
function matchByTitle(q, tasks) {
  const words = wordsOf(q).filter((w) => w.length >= 3 && !COMMON.has(w));
  if (!words.length) return [];
  const scored = tasks
    .map((t) => ({ t, score: words.filter((w) => t.title.toLowerCase().includes(w)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  return scored.filter((x) => x.score === scored[0].score).map((x) => x.t);
}

// question: the text the user typed.
// snapshot: { today, project: { name }, members: [{ id, name }], tasks: [...] } built in routes/ai.js.
// user:     the person asking ({ id, name }), needed for "my tasks".
export function answerBuiltin(question, snapshot, user = {}) {
  const q = question.toLowerCase();
  const { members, tasks, today } = snapshot;

  // A list answer: a heading with the count, then one line per task.
  const list = (found, heading, nothing) =>
    (found.length ? `${heading}\n${lines(found.map((t) => taskLine(t, today)))}` : nothing);

  if (/^\s*help\b|what can you/.test(q)) return HELP;

  // 1. Workload: who has the most open tasks.
  if (/workload|busiest|most (open |pending )?(tasks|work)|per member|each member/.test(q)) return workload(snapshot);

  const scope = findScope(q, members, user);
  const who = scope ? scope.who : '';
  const pool = scope ? tasks.filter(scope.match) : tasks;
  const open = pool.filter((t) => t.status !== 'done');

  // 2. A clear request for the overview of the whole project.
  if (!scope && /summary|overview|percent|how far|how are we doing/.test(q)) return summary(snapshot);

  // 3. Overdue: the due date has passed and the task is not done.
  if (/overdue|\blate\b|past due|behind schedule|missed/.test(q)) {
    const overdue = open.filter((t) => t.due_date && t.due_date < today).sort(byDueDate);
    return list(overdue, `${plural(overdue.length, 'open task')}${who} overdue:`, `No open task${who} is overdue.`);
  }

  // 4. Due soon: today, this week (the next 7 days) or the next N days.
  const days = dueWindow(q);
  if (days !== null) {
    const when = days === 0 ? 'today' : `in the next ${plural(days, 'day')}`;
    const soon = open
      .filter((t) => t.due_date && daysBetween(today, t.due_date) >= 0 && daysBetween(today, t.due_date) <= days)
      .sort(byDueDate);
    return list(soon, `${plural(soon.length, 'open task')}${who} due ${when}:`, `No open task${who} is due ${when}.`);
  }

  // 5. By priority. Only tasks that are not done are listed.
  const priority = /\bhigh\b|urgent|important|critical/.test(q) ? 'high'
    : /priorit/.test(q) && /\bmedium\b/.test(q) ? 'medium'
    : /priorit/.test(q) && /\blow\b/.test(q) ? 'low'
    : null;
  if (priority) {
    const found = open.filter((t) => t.priority === priority).sort(byImportance);
    return list(found, `${plural(found.length, `${priority} priority task`)}${who} not done yet:`,
      `No ${priority} priority task${who} is waiting.`);
  }

  // 6. By status. "Not done" means everything that is still open.
  const status = /not (done|completed?|finished)|unfinished|incomplete|\bopen\b|remaining|pending/.test(q) ? 'open'
    : /in[ -]progress|ongoing|working on|being worked|started/.test(q) && !/not started/.test(q) ? 'in_progress'
    : /to[ -]?do\b|not started|backlog/.test(q) ? 'todo'
    : /\bdone\b|completed?\b|finished|closed/.test(q) ? 'done'
    : null;
  if (status && status !== 'open') {
    const found = pool.filter((t) => t.status === status).sort(byImportance);
    return list(found, `${plural(found.length, 'task')}${who} in ${STATUS_LABEL[status]}:`,
      `No task${who} is in ${STATUS_LABEL[status]}.`);
  }

  // 7. A person (or "unassigned") with nothing more specific: their open tasks, most important first.
  if (scope || status === 'open') {
    const sorted = [...open].sort(byImportance);
    return list(sorted, `${plural(sorted.length, 'open task')}${who}, most important first:`, `No open task${who}.`);
  }

  // 8. A task mentioned by a word from its title.
  const named = matchByTitle(q, tasks);
  if (named.length === 1) return describeTask(named[0], today);
  if (named.length > 1) return `Several tasks match:\n${lines(named.map((t) => taskLine(t, today)), 8)}`;

  // 9. Looser words that still mean "how is the project going?".
  if (/\bprogress\b|\bstatus\b|how many|report|\bstats\b/.test(q)) return summary(snapshot);

  return `I did not understand that question.\n${HELP}`;
}
