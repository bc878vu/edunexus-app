// Display-time formatter for paper reviews (Boss order 2026-12-07):
// a submitted review may arrive as one raw blob ("1. ... 2. ... 3. ..."
// with no line breaks). The site must SHOW it as a clean numbered list
// with labelled MCQ / subjective sections, and share the same formatted
// text on WhatsApp — "raw data na bny". Stored data is NEVER changed:
// formatting happens only when rendering a card or building a share/copy
// text. If text cannot be parsed safely it is rendered as-is (fallback).

// Old legacy reviews were stored with lead-in lines ("Paper Content:",
// "Topics:CS401") at the top of the summary. Strip those leading lines
// for DISPLAY and SHARE only — the stored text is untouched.
const REVIEW_LEAD_IN = [
  // "Paper Content:" with optional markdown asterisks ("*Paper Content:*").
  /^\s*\**\s*paper content\s*:?\s*\**\s*$/i,
  // "Topics:CS401" (optional asterisks/spaces). A course-code token is
  // required so a genuine first line like "Topics: arrays and trees"
  // is kept as content, not stripped as a lead-in.
  /^\s*\**\s*topics\s*:\s*\**\s*[A-Za-z]{2,}\d{3,}\b.*$/i,
  // A forwarded header line: "📖 *Course Code* EDU405" / "Course Code: CS101".
  /^\s*(?:📖\s*)?\**\s*course code\s*\**\s*:?\s*\**\s*[A-Za-z]{2,}\d{3,}\b\s*\**\s*$/i,
];
export function stripReviewLeadIns(value) {
  const lines = String(value || '').split('\n');
  let start = 0;
  const isLeadIn = (line) => !line.trim() || REVIEW_LEAD_IN.some((re) => re.test(line));
  while (start < lines.length && isLeadIn(lines[start])) start++;
  const stripped = lines.slice(start).join('\n').trim();
  return stripped || String(value || '');
}

// ---------------------------------------------------------------------------
// Structured blocks: { kind: 'paragraph', text }
//                     { kind: 'list', start, q, items }
//                     { kind: 'bullets', items }
//                     { kind: 'heading', text }        ("Long 1 - ..." / "Second Review - ...")
//                     { kind: 'section', title, blocks }
// A list keeps the original numbering (start) and whether items were
// "Q1:" style (q) so the plain-text form re-renders identically.
// ---------------------------------------------------------------------------

const SECTION_DEFS = [
  { pattern: /^mcqs?$/i, title: 'MCQs' },
  { pattern: /^subjective$/i, title: 'Subjective' },
  // "Objectives." / "Objectives:" (plural) keeps its plural title; the
  // singular "Objective" below still maps to "Objective".
  { pattern: /^objectives$/i, title: 'Objectives' },
  { pattern: /^objective$/i, title: 'Objective' },
  { pattern: /^subjective\s+part$/i, title: 'Subjective' },
  { pattern: /^objective\s+part$/i, title: 'Objective' },
  { pattern: /^short\s+questions?$/i, title: 'Short Questions' },
  { pattern: /^long\s+questions?$/i, title: 'Long Questions' },
  // "Detailed question" is the long-question label in some papers.
  { pattern: /^detailed\s+questions?$/i, title: 'Long Questions' },
  { pattern: /^short\s+qs?$/i, title: 'Short Questions' },
  { pattern: /^long\s+qs?$/i, title: 'Long Questions' },
  { pattern: /^short$/i, title: 'Short Questions' },
  { pattern: /^long$/i, title: 'Long Questions' },
  // Students write the abbreviations "S/Q" and "L/Q" for the same sections.
  { pattern: /^s\/q$/i, title: 'Short Questions' },
  { pattern: /^l\/q$/i, title: 'Long Questions' },
  // "S.Qs:" / "L.Q:" — the same abbreviations dotted.
  { pattern: /^s\.qs?$/i, title: 'Short Questions' },
  { pattern: /^l\.q$/i, title: 'Long Questions' },
  // "SQ 1. ..." / "LQ 1. ..." — the same abbreviations without the slash.
  { pattern: /^sqs?$/i, title: 'Short Questions' },
  { pattern: /^lqs?$/i, title: 'Long Questions' },
];
const canonicalTitle = (raw) => {
  const def = SECTION_DEFS.find(d => d.pattern.test(raw.trim()));
  return def ? def.title : raw.trim();
};

// A section header is a known title followed by ":" — at the start of a
// line, or after a sentence terminator — or a whole line that is just the
// title (with an optional ":"). "MCQs: From Handouts & Files." is a header
// with prose content; "the mcqs were easy" is not a header.
function nextColonHeader(s) {
  const re = /(MCQs?|Objective Part|Subjective Part|Objectives?|Subjective|Short\s+Questions?|Long\s+Questions?|Detailed\s+Questions?|Short\s+Qs?|Long\s+Qs?|Short|Long|S\/Q|L\/Q|S\.Qs?|L\.Q)\s*:/gi;
  for (const m of s.matchAll(re)) {
    const before = s.slice(0, m.index);
    if (m.index === 0 || /[.!?]["')\]\p{Extended_Pictographic}]?\s+$/u.test(before)) {
      return { index: m.index, end: m.index + m[0].length, title: canonicalTitle(m[1]) };
    }
  }
  return null;
}

// A section label followed by a period, not a colon ("Objectives.
// Mostly from handouts. ... Subjective. Mostly conceptual questions.
// Q. ..."). The label must open a sentence — at the start of the text
// or after a sentence terminator — and content must follow, so "the
// objective was ..." (mid-sentence) and a trailing "MCQs." never match.
function nextPeriodHeader(s) {
  const re = /(Objectives?|Subjective|MCQs?)\s*\./gi;
  for (const m of s.matchAll(re)) {
    const before = s.slice(0, m.index);
    if (m.index === 0 || /[.!?]["')\]\p{Extended_Pictographic}]?\s+$/u.test(before)) {
      const after = s.slice(m.index + m[0].length);
      if (/^\s*\S/.test(after)) {
        return { index: m.index, end: m.index + m[0].length, title: canonicalTitle(m[1]) };
      }
    }
  }
  return null;
}

// "SQ 1. ..." / "LQ 1. ..." — the S/Q and L/Q abbreviations without a
// colon, directly before a numbered item ("SQ 1.define morphemes 2.Define
// inflection ... LQ 1.five nouns ..."). The numbered-item lookahead and
// the word boundary keep ordinary prose ("my sq score") out.
function nextSqLqHeader(s) {
  const re = /\b(S\/Q|L\/Q|SQ|LQ)\s+(?=\d{1,2}[.):])/g;
  for (const m of s.matchAll(re)) {
    return { index: m.index, end: m.index + m[0].length, title: canonicalTitle(m[1]) };
  }
  return null;
}

function splitSections(text) {
  const segments = [];
  let current = { title: null, text: '' };
  // Blank lines are kept: they separate a list from a closing paragraph
  // ("1. ...\n2. ...\n\nThe paper was easy.") — dropping them would merge
  // the paragraph into the last list item.
  const appendText = (t) => {
    current.text = current.text ? current.text + '\n' + t : t;
  };
  const startSection = (title) => {
    if (current.text.trim() !== '' || current.title !== null) segments.push(current);
    current = { title, text: '' };
  };
  for (const line of text.split('\n')) {
    // Markdown-bold/italic labels ("**Short Questions:**", "*Short
    // question*", "*Detailed question*") are section labels too — strip
    // the asterisks before matching. A line that is only a label never
    // becomes a section ("*Important Topics*" is not a section title).
    const deStarred = line.trim().replace(/^\*+/, '').replace(/\*+$/, '').trim();
    const bare = deStarred.match(/^(MCQs?|Objective Part|Subjective Part|Objectives?|Subjective|Short\s+Questions?|Long\s+Questions?|Detailed\s+Questions?|Short\s+Qs?|Long\s+Qs?|Short|Long|S\/Q|L\/Q|S\.Qs?|L\.Q|SQ|LQ)\s*\.?\s*:?\s*$/i);
    if (bare) { startSection(canonicalTitle(bare[1])); continue; }
    let rest = line;
    for (;;) {
      const colon = nextColonHeader(rest);
      const sqLq = nextSqLqHeader(rest);
      const period = nextPeriodHeader(rest);
      const h = [colon, sqLq, period].filter(Boolean).sort((a, b) => a.index - b.index)[0];
      if (!h) { appendText(rest); break; }
      appendText(rest.slice(0, h.index));
      startSection(h.title);
      rest = rest.slice(h.end).trimStart();
    }
  }
  if (current.text.trim() !== '' || current.title !== null) segments.push(current);
  return segments;
}

// A numbered-item marker: "1.", "1)", "1 -", "1-", "1 :", "1 )", "Q1:",
// "Q1.", "Q 2" — or a bare "1 " but only when the next word starts with
// a capital letter, so "2 brothers" or "10% or 1/10" never split. ("Q 2"
// is the same question marker with a space; the "Q" prefix is the signal,
// so its item may start lowercase — see findMarkers.) A bare "1:" needs
// the item to start with a letter, quote or paren (see findMarkers), so
// times like "9:30 AM" never become items. A marker must be preceded by
// the start of the text, whitespace, or "(", so digits inside a larger
// number ("4096", "2026") never match. The separator does NOT consume the
// space after it: a rejected candidate such as "(6)" must not swallow the
// separator the next real marker ("2 Assalam") needs. The "1-" form
// ("1- level order traversal 2- array ...") and the spaced "1 )" form
// ("1 )backup types 2) actively ...") are the same typo variants. A bare
// "-" with no space ("1-Normative 2-Positive ... 14-law of demand") is
// the same dash separator glued to the title — it is a marker only at a
// line start (see findMarkers), so mid-line ranges ("5-6 MCQs") and
// hyphenated words ("1-day shipping") never qualify. An item may start
// with "~" ("2. ~p implies q") or "_" ("1._How biophysics...?_").
const MARKER_RE = /(^|[\s(])(Q\.?\s*)?(\d{1,2})([.):]|-\s+|-(?=[A-Za-z"'(])|\s+[.):]|\s+-\s+|\s+)(?=\s*[A-Za-z"'(0-9_~])/g;

function findMarkers(chunk) {
  const found = [];
  for (const m of chunk.matchAll(MARKER_RE)) {
    const sep = m[4];
    const q = Boolean(m[2]);
    const rest = chunk.slice(m.index + m[0].length);
    const after = (rest.match(/^\s*(\S)/) || [])[1] || '';
    const afterText = rest.replace(/^\s+/, '');
    // A bare "N:" marker is a list item only when the item starts with a
    // letter, quote, paren or "~" — never a digit, so times ("9:30 AM")
    // and years ("1: 2026") never become items. ("Q1:" already allows
    // ":".)
    // The separator may carry a space ("1 : method"), so compare trimmed.
    // A single digit followed by a space and a letter ("1 : 5 disadvantage
    // of Diversity?") is a real item start, not a time or a year.
    if (sep.trim() === ':' && !q && !/^[A-Za-z"'(/~]/.test(after) && !/^\d\s+[A-Za-z]/.test(afterText)) continue;
    // A spaced separator ("1 )") is a typo variant of a single-digit item
    // number. "10 )" inside "( base 10 )notation" is a parenthesised
    // number, not an item — two-digit numbers never take a spaced
    // separator, or "7 bits( base 10 )notation represents" would lose its
    // "10" to a phantom marker and split the list.
    if (/^\s+[.):]$/.test(sep) && Number(m[3]) >= 10) continue;
    // A bare separator after a Q marker ("Q 2 call by reference ...") is
    // still a list item: the "Q" prefix is the signal, so the item may
    // start lowercase. A bare numbered marker still needs a capital.
    if (/^\s+$/.test(sep) && !q && !/^[A-Z]/.test(after)) continue;
    if (/^[0-9]/.test(after)) {
      // The item text starts with a number ("6)4 kilobytes", "8)1/2
      // fractional"): allow it only for ")" / ":" / "-" separators and
      // only when the number is followed by a space, "/" or the end —
      // so a decimal ("3.5") never becomes a marker. A "." separator
      // also allows it when the number is a count followed by a space
      // and a word ("1. 2 features of primary affixes", "3. 5 C likhne
      // the") — a decimal has no space after its digit, so it still
      // never qualifies. A parenthesised number ("(6) 2 ...") is
      // content, never a marker.
      if (m[1] === '(') continue;
      const restTrim = rest.replace(/^\s+/, '');
      if (sep.trim() === '.') {
        // A digit-start item may be a range ("5–7 MCQs", "5-6 questions")
        // or a percentage ("100% conceptual paper") — neither is a
        // decimal, so neither blocks the run.
        if (!/^\d+\s+[A-Za-z]/.test(restTrim)
          && !/^\d+[–—-]\d+\s+[A-Za-z]/.test(restTrim)
          && !/^\d+%\s+[A-Za-z]/.test(restTrim)) continue;
      } else {
        if (![')', ':', '-'].includes(sep.trim())) continue;
        if (!/^\d+(?:[\s/]|$)/.test(restTrim)) continue;
      }
    }
    // A parenthesised marker "(1) Memorandum" starts at the "(" itself,
    // so the "(" does not dangle at the end of the preceding paragraph or
    // item — the list item is "Memorandum ...", not "( Memorandum ...".
    const pos = m[1] === '(' ? m.index : m.index + m[1].length;
    // A bare "-" separator ("1-Normative", "14-law of demand") is a list
    // marker only at a line start — mid-line "5-6" ranges and hyphenated
    // words ("1-day shipping") never qualify.
    if (sep === '-' && !/(^|\n)\s*$/.test(chunk.slice(0, pos))) continue;
    found.push({
      pos,
      end: m.index + m[0].length,
      q,
      num: Number(m[3]),
      sep,
      paren: m[1] === '(',
    });
  }
  // A "Q1:" that directly follows its own numbered marker ("1. Q1: ...")
  // is the item's content, not a new list marker — drop it so the
  // numbered run survives ("1. Q1: ... 2. Q2: ..." is one list of 5,
  // not five orphaned markers). Only when the two touch (whitespace
  // only between them) and the numbers match.
  return found.filter((mk, i) => {
    if (!mk.q || i === 0) return true;
    const prev = found[i - 1];
    if (prev.q || prev.num !== mk.num) return true;
    return !/^\s*$/.test(chunk.slice(prev.end, mk.pos));
  });
}

function validRunStart(chunk, marker) {
  const pos = marker.pos;
  let before = chunk.slice(0, pos);
  // A parenthesised marker "(1) Memorandum" starts at the "(" — judge by
  // the text before it. But "(1 - lambda)" is maths inside parens, not a
  // list item: its "(" belongs to the expression, so the run start is
  // judged with the "(" in place and fails.
  if (marker.paren && marker.sep !== ')' && marker.sep !== '.') before += '(';
  if (/(^|\n)\s*$/.test(before)) return true;
  // An emoji after a sentence ("..🙈 1. What is ...") still ends it.
  if (/[.!?]["')\]\p{Extended_Pictographic}]?\s+$/u.test(before)) return true;
  // A list introduced by a colon or dash ("Short thy: 1) ...", "Subjective
  // type: Q1. ...", "3 marks questions: 1: ...", "types of lease:— 1-
  // Operating lease 2- financial lease") starts right after it.
  if (/[:–—]\s+$/.test(before)) return true;
  // A list introduced by a bare section word ("Short question 1 : ...",
  // "Short 1- rotate ...", "Long Questions 1. Explain ...") starts right
  // after that word.
  if (/\b(short|long|mcqs?|subjective|objective|questions?)\s+$/i.test(before)) return true;
  return false;
}

// Group consecutive markers (1, 2, 3 … or Q1, Q2, Q3 …) into runs. A run
// needs at least 2 items and a valid start (text start, line start, or
// after a sentence terminator) — so "I have 2 brothers and 3 sisters"
// stays prose, while a real "1. ... 2. ... 3. ..." becomes a list.
// Inside a labelled section a lone "1. ..." is unambiguous, so a single
// item is a list there too (allowSingle).
function findListRuns(markers, chunk, allowSingle) {
  const runs = [];
  // Weak bare markers dropped while a run was in progress (see below) —
  // splitNumberedLists must not let one cut the last item short.
  const dropped = new Set();
  let run = [];
  const flush = () => {
    // A run of 3+ parenthesised markers "(1) ... (2) ... (3) ..." is a
    // list even when it follows a bare date prefix ("ENG201 -7th Dec (1)
    // Memorandum ...") with no terminator or colon before it. Two alone
    // are not enough — "(1) + (2) = 3" is maths, not a list.
    const parenRun = run.length >= 3 && run[0].paren;
    // A run of 3+ consecutive markers is a list even when it starts
    // mid-sentence ("Ppr bht asan thaa 1.Bionic ... 2.Primary ...
    // 3. Convert ...", "CS605 Midterm Paper Review 1. Software
    // Development Loop ... 2. Problem Identification ..."), and a Q-run
    // of 2+ is a list too ("... jo list ma ha Q1: ... Q2: ... Q3: ...").
    // The marker-level guards (capital after a bare separator, digit-item
    // guard, "N:" time/year guard) already keep prose numbers out, so the
    // sentence-terminator requirement is not needed for these runs. A
    // 2-item numbered run still needs a valid start, so a 2-item run
    // after prose stays prose (round 3).
    const midSentenceRun = run.length >= 3 || (run.length >= 2 && run[0].q);
    if (run.length >= 2 && (validRunStart(chunk, run[0]) || parenRun || midSentenceRun)) runs.push(run);
    else if (allowSingle && run.length === 1 && validRunStart(chunk, run[0])) runs.push(run);
    run = [];
  };
  for (const c of markers) {
    const last = run[run.length - 1];
    if (last && c.q === last.q && c.num === last.num + 1) run.push(c);
    else {
      // A weak bare marker ("Volume of box 1 Volume ...", "3. 5 C ...")
      // inside another run is a number reference, not a list item — drop
      // it instead of letting it break the run ("Long Q1: ... Q2: ..."
      // must not be split by the "1" in "box 1"). But a weak marker
      // after a label word or a colon/dash ("Long Question 1 ...")
      // starts a new list — keep it.
      const beforeMarker = chunk.slice(0, c.pos);
      const newListStart = /[:–—]\s+$/.test(beforeMarker)
        || /\b(short|long|mcqs?|subjective|objective|questions?)\s+$/i.test(beforeMarker);
      if (run.length && !c.q && /^\s+$/.test(c.sep) && !newListStart) { dropped.add(c.pos); continue; }
      flush(); run = [c];
    }
  }
  flush();
  return { runs, dropped };
}

const collapseWhitespace = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Markdown-italic wrap ("_How biophysics...?_") is markup, not words —
// strip one leading and one trailing underscore when an item is wrapped
// in both. A lone leading underscore ("_private variable") is content.
const stripItalicWrap = (s) => (s.length > 2 && s.startsWith('_') && s.endsWith('_') ? s.slice(1, -1) : s);

// A run of bare "Q." markers ("Q. List the four types of individual
// rational decision making model. Q. Characteristics of structured
// decision-making. Q. A parcel company ... Q. A company has many
// departments ...") is a numbered list of questions. A single "Q." alone
// is not a list, and a "Q." that does not open a sentence (after a comma,
// or "Q. 5" as a reference) never starts one — the first marker needs a
// text/line start, a sentence terminator, or a colon/dash before it. The
// items render as "Q1: ..." in the share text and as a numbered list on
// the card, like "Q1:" markers. Returns null when there is no Q-run.
const BARE_Q_RE = /(^|[\s(])Q\.\s+(?=[A-Za-z"'(])/g;

function splitQItems(chunk) {
  const markers = [];
  for (const m of chunk.matchAll(BARE_Q_RE)) {
    markers.push({ pos: m.index + m[1].length, end: m.index + m[0].length });
  }
  if (markers.length < 2) return null;
  const first = markers[0];
  const before = chunk.slice(0, first.pos);
  const validStart = /(^|\n)\s*$/.test(before)
    || /[.!?]["')\]]?\s+$/.test(before)
    || /[:–—]\s+$/.test(before);
  if (!validStart) return null;
  const blocks = [];
  const proseBefore = chunk.slice(0, first.pos).trim();
  if (proseBefore) blocks.push(...splitNumberedLists(proseBefore));
  const last = markers[markers.length - 1];
  // The last item ends at a blank line or a trailing Tip:/Note: label,
  // like the last numbered item — trailing prose is not swallowed.
  let cutEnd = chunk.length;
  const restAfterLast = chunk.slice(last.end);
  const blank = restAfterLast.search(/\n\s*\n/);
  if (blank !== -1) cutEnd = last.end + blank;
  const label = restAfterLast.match(/([.!?]["')\]]?\s+)(Tip|Note|Important|Remember)\s*:/);
  if (label) {
    const labelPos = last.end + label.index + label[1].length;
    if (labelPos > last.end && labelPos < cutEnd) cutEnd = labelPos;
  }
  const items = markers.map((mk, i) => {
    const end = i + 1 < markers.length ? markers[i + 1].pos : cutEnd;
    return stripItalicWrap(collapseWhitespace(chunk.slice(mk.end, end)));
  });
  blocks.push({ kind: 'list', start: 1, q: true, items });
  const tail = chunk.slice(cutEnd).trim();
  if (tail) blocks.push(...splitNumberedLists(tail));
  return blocks;
}

function splitNumberedLists(chunk, allowSingle = false) {
  const markers = findMarkers(chunk);
  const { runs, dropped } = findListRuns(markers, chunk, allowSingle);
  if (!runs.length) {
    // No numbered run — a run of bare "Q." items is a list too.
    const qBlocks = splitQItems(chunk);
    if (qBlocks) return qBlocks;
    const text = chunk.trim();
    return text ? [{ kind: 'paragraph', text }] : [];
  }
  const blocks = [];
  let cursor = 0;
  for (const run of runs) {
    const before = chunk.slice(cursor, run[0].pos).trim();
    if (before) {
      // A section-label word ("Short Question") at the end of the text
      // before a list belongs to the list, not the preceding prose — emit
      // it as its own line, matching the tail cut for labels after a list
      // ("Mcqs some from files. Short Question 1 Cerci ..." -> paragraph
      // "Mcqs some from files.", paragraph "Short Question", list).
      const labelAtEnd = before.match(/^(.*?)\b(short\s+questions?|long\s+questions?|short|long|mcqs?|subjective|objective|questions?)\s*$/i);
      if (labelAtEnd && labelAtEnd[1].trim()) {
        blocks.push({ kind: 'paragraph', text: labelAtEnd[1].trim() });
        blocks.push({ kind: 'paragraph', text: labelAtEnd[2] });
      } else if (labelAtEnd) {
        blocks.push({ kind: 'paragraph', text: labelAtEnd[2] });
      } else {
        blocks.push({ kind: 'paragraph', text: before });
      }
    }
    const lastMarker = run[run.length - 1];
    // The last item ends at the next candidate marker, a blank line, or
    // the chunk end — a trailing "4. Fourth" after a 1, 2 run must not be
    // swallowed into item 2. A dropped weak marker ("box 1", "5 C") is
    // not a candidate: it is content inside the last item.
    const nextIdx = markers.findIndex(m => m.pos > lastMarker.pos && !dropped.has(m.pos));
    const nextPos = nextIdx === -1 ? chunk.length : markers[nextIdx].pos;
    const restAfterLast = chunk.slice(lastMarker.end);
    // The last item ends at a blank line — unless the lines after it are
    // the item's own options ("· A) ...") or its answer ("Answer: B"),
    // which belong to the item ("Q14. ...\n\n· A) Condition\n... Answer:
    // C" is one item, not a question plus a dangling paragraph).
    let lastEnd = nextPos;
    let searchFrom = 0;
    for (;;) {
      const rel = restAfterLast.slice(searchFrom).search(/\n\s*\n/);
      if (rel === -1) break;
      const absPos = lastMarker.end + searchFrom + rel;
      if (absPos >= nextPos) break;
      const after = restAfterLast.slice(searchFrom + rel).replace(/^\s+/, '');
      const nextLine = after.split('\n')[0] || '';
      if (/^[·•]/.test(nextLine) || /^\*\s/.test(nextLine) || /^-\s/.test(nextLine) || /^Answer\s*:/i.test(nextLine)) {
        searchFrom = searchFrom + rel + 1;
        continue;
      }
      lastEnd = absPos;
      break;
    }
    // A trailing note ("Tip: ...", "Note: ...") after the last item is a
    // closing paragraph, not part of the last question — cut the item at
    // the label so the note becomes trailing prose.
    let cutEnd = lastEnd;
    const label = restAfterLast.match(/([.!?]["')\]]?\s+)(Tip|Note|Important|Remember)\s*:/);
    if (label) {
      const labelPos = lastMarker.end + label.index + label[1].length;
      if (labelPos > lastMarker.end && labelPos < cutEnd) cutEnd = labelPos;
    }
    // A section-label word ("Long question") sitting between the last item
    // and the next list belongs to the next list, not the last item — cut
    // the item before it so the tail recursion renders it as its own line
    // ("Write a note on chronological order Long question 1- write ..." ->
    // item "Write a note on chronological order", line "Long question",
    // list "1. write a note on classification ...").
    if (nextIdx !== -1) {
      const itemSlice = chunk.slice(lastMarker.end, lastEnd);
      const tailLabel = itemSlice.match(/(short\s+questions?|long\s+questions?|short|long|mcqs?|subjective|objective|questions?)\s*$/i);
      if (tailLabel) {
        const tailLabelPos = lastMarker.end + tailLabel.index;
        if (tailLabelPos > lastMarker.end && tailLabelPos < cutEnd) cutEnd = tailLabelPos;
      }
    }
    // The last item also ends at a line break when the item already ends
    // with a sentence terminator and the next line starts a new sentence
    // ("4. _What is quasi-state equilibrium?_\nMcqs from handouts." —
    // the "Mcqs..." line is trailing prose, not part of the question).
    // A continuation line starting with an option ("· A) ..."), an answer
    // ("Answer: B") or a lowercase word never cuts the item.
    const itemSlice = chunk.slice(lastMarker.end, cutEnd);
    const lineCut = itemSlice.match(/([.!?]["')\]_]?)\n\s*(?=[A-Z])(?!Answer\s*:)/);
    if (lineCut) {
      const cutPos = lastMarker.end + lineCut.index + lineCut[1].length;
      if (cutPos > lastMarker.end && cutPos < cutEnd) cutEnd = cutPos;
    }
    const items = run.map((marker, i) => {
      const end = i + 1 < run.length ? run[i + 1].pos : cutEnd;
      return stripItalicWrap(collapseWhitespace(chunk.slice(marker.end, end)));
    });
    blocks.push({ kind: 'list', start: run[0].num, q: run[0].q, items });
    cursor = cutEnd;
    while (cursor < chunk.length && (chunk[cursor] === '\n' || chunk[cursor] === ' ')) cursor++;
    // Anything left after the list is trailing prose — it may hold another
    // list, so recurse on it. The recursion consumes the rest of the chunk,
    // so no later run from this chunk may be processed again.
    const tail = chunk.slice(cursor).trim();
    if (tail) {
      blocks.push(...splitNumberedLists(tail, allowSingle));
      cursor = chunk.length;
      break;
    }
  }
  const tail = chunk.slice(cursor).trim();
  if (tail) blocks.push({ kind: 'paragraph', text: tail });
  return blocks;
}

// ---------------------------------------------------------------------------
// Line-level structure (round 3): solved papers arrive with REAL line
// breaks — "Long 1 - <title>" headings, worked solutions and code on one
// line each, dash-bullet method steps, and an "Additional answers from a
// second review" appendix. The card renders <p> with pre-wrap and the
// share text keeps "\n", so a multi-line paragraph already shows one line
// per step — the line pass only has to carve out the headings, the
// appendix section and the dash bullets. Plain runs still go through the
// numbered-list splitter.
// ---------------------------------------------------------------------------

// A question heading is a whole line "Long 1 - <title>", "Short 2 - ...",
// "MCQ 1 - ...", "Q 1 - ..." or "Question 1: ...". The title must not
// itself contain another heading (an inline "Question 1: ... Question 2:
// ..." is not a heading) and is capped at 160 chars so a run-on line
// never swallows the whole review. "Short 1 similarities ..." has no
// dash/colon after the number, so it is not a heading.
const QUESTION_HEADING_RE = /^(Long|Short|MCQ|Q|Question)\s*(\d{1,2})\s*([-–—:])\s*(.+)$/i;
const SECOND_REVIEW_HEADING_RE = /^Second\s+Review\s*[-–—:]\s*(.+)$/i;
const ADDITIONAL_SECTION_RE = /^(Additional\s+answers?\b.*|Second\s+review\s+answers?\b.*)$/i;
// A dash line is a maths line when it starts with a bare identifier
// followed by an operator ("- lambda^3 ...", "- dy/dx + y = ..."), or a
// function call that contains "=" or "^" ("- sin(x) + cos(x) = 0"). A
// sentence ("- If no such row appears, the system is consistent ...",
// "- Note (see lecture 5) ...") starts with a word followed by another
// word, so it stays a bullet.
const MATH_DASH_RE = /^-\s*[A-Za-z]\w*\s*(\^|[+\-*/=<>])/;
const MATH_FN_RE = /^-\s*[A-Za-z]\w*\s*\(/;
const isMathDashLine = (line) => MATH_DASH_RE.test(line) || (MATH_FN_RE.test(line) && /[=^]/.test(line));
// A dash bullet is a line starting "- " followed by a letter, quote or
// paren. A math line never qualifies: "-lambda^3" has no space after the
// dash and "- 2x^2" starts with a digit.
const DASH_BULLET_RE = /^-\s+[A-Za-z"'(]/;

function matchQuestionHeading(line) {
  const m = line.match(QUESTION_HEADING_RE);
  if (!m) return null;
  const title = m[4].trim();
  if (!title || title.length > 160) return null;
  if (/\b(Long|Short|MCQ|Q|Question)\s*\d{1,2}\s*[-–—:]/.test(title)) return null;
  // "Q1: ..." is a numbered item (round-1 "Q1:" style), not a heading — a
  // bare "Q" needs a space before the number ("Q 1: ...") or a dash
  // separator ("Q1 - ...").
  if (/^q$/i.test(m[1]) && m[3] === ':' && !/^Q\s+\d/i.test(line)) return null;
  return m;
}

// A "Question no N:" heading is a whole line "Short Question no 1: ...",
// "Short Q NO 1: ...", "Q no 2: ...", "long Q no 1 ..." — the same
// question, labelled with "no" instead of a dash or colon. Each one is
// a bold heading (the question text follows on the same line, verbatim).
// The title is capped at 160 chars and must not contain another heading.
const QUESTION_NO_HEADING_RE = /^(?:(Short|Long)\s+(?:Question|Q)\s+no|Q\s+no)\.?\s*(\d{1,2})\s*[:–—]?\s*(.+)$/i;

function matchQuestionNoHeading(line) {
  const m = line.match(QUESTION_NO_HEADING_RE);
  if (!m) return null;
  const title = m[3].trim();
  if (!title || title.length > 160) return null;
  if (/\b(Long|Short|MCQ|Q|Question)\s*\d{1,2}\s*[-–—:]/.test(title)) return null;
  if (/\b(Long|Short)\s+(Question|Q)\s+no\.?\s*\d/i.test(title)) return null;
  return m;
}

// A "SECTION A:" heading is a whole line "SECTION A: MULTIPLE CHOICE
// QUESTIONS (14 Marks)" — the paper's own section divider. Capped at 160
// chars so a run-on line never swallows the whole review.
const SECTION_HEADING_RE = /^SECTION\s+[A-Z]\s*:.*$/i;

function matchSectionHeading(line) {
  return line.length <= 160 && SECTION_HEADING_RE.test(line);
}

// A blank line ends the current plain run — UNLESS the run is a list in
// progress AND the next content line continues it. A run is in progress
// when the chunk holds a run-start marker; it continues when the next
// line is the next consecutive item number ("Q13. ...\n\nQ14. ..."), or
// the current item's options ("· A) ...") / answer ("Answer: B"). A bare
// line-start marker alone is NOT evidence: validRunStart accepts any
// marker at a line start, so a date ("29 December 1930.", "8 August
// 1942") inside prose would otherwise glue two paragraphs into one
// chunk that forms no list at all — and a blank line before a NEW list
// ("*ENG 512 ...\n\n1. *Collective Language Aspects*") flushes the
// header first. Plain prose ("Para one.\n\nPara two.") still splits,
// and decimals ("2.5 and 3.5") never start a list.
function plainRunContinues(plainLines, allLines, blankIdx) {
  const chunk = plainLines.join('\n');
  const run = findMarkers(chunk).filter((m) => validRunStart(chunk, m));
  if (!run.length) return false;
  const last = run[run.length - 1];
  for (let j = blankIdx + 1; j < allLines.length; j++) {
    const t = allLines[j].trim();
    if (!t || /^-{3,}\s*$/.test(t)) continue;
    if (/^[·•]/.test(t) || /^\*\s/.test(t) || /^-\s/.test(t) || /^Answer\s*:/i.test(t)) return true;
    const nextMarkers = findMarkers(t);
    if (nextMarkers.length && nextMarkers[0].pos === 0 && nextMarkers[0].num === last.num + 1) return true;
    return false;
  }
  return false;
}

// Line pass over one section segment. Returns flat items:
//   { kind: 'paragraph'|'list'|'bullets', ... }  (as before)
//   { kind: 'heading', text }                    ("Long 1 - ..." / "Second Review - ...")
//   { kind: 'sectionStart', title }              ("Additional answers from a second review ...")
// A blank line ends the current plain run, so paragraphs stay separate.
function splitStructuredLines(text, allowSingle) {
  const items = [];
  let plain = [];
  let bullets = [];
  const flushPlain = () => {
    if (!plain.length) return;
    items.push(...splitNumberedLists(plain.join('\n'), allowSingle));
    plain = [];
  };
  const flushBullets = () => {
    if (!bullets.length) return;
    // A run needs at least 2 items — a single bullet line stays prose,
    // with its marker intact ("• One bullet only, no run.").
    if (bullets.length === 1) {
      items.push({ kind: 'paragraph', text: bullets[0].raw });
    } else {
      items.push({ kind: 'bullets', items: bullets.map((b) => b.item) });
    }
    bullets = [];
  };
  const lines = String(text || '').split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const trimmed = line.trim();
    if (!trimmed) {
      if (plain.length && plainRunContinues(plain, lines, li)) { plain.push(line); continue; }
      flushPlain(); flushBullets(); continue;
    }
    // A "---" rule line is a separator, not content — drop it (it is not
    // a word). Dropping it keeps a "Q1. ... --- Q2. ..." run in one
    // plain chunk instead of leaving "---" at the end of an item.
    if (/^-{3,}\s*$/.test(trimmed)) continue;
    if (matchQuestionHeading(trimmed) || matchQuestionNoHeading(trimmed) || SECOND_REVIEW_HEADING_RE.test(trimmed) || matchSectionHeading(trimmed)) {
      flushPlain(); flushBullets();
      items.push({ kind: 'heading', text: trimmed });
      continue;
    }
    if (ADDITIONAL_SECTION_RE.test(trimmed)) {
      flushPlain(); flushBullets();
      items.push({ kind: 'sectionStart', title: trimmed });
      continue;
    }
    // A "•" bullet line ("• Which Boolean operation...?", "•BONIC, MIDI,
    // SDXC abbreviation.") is a bullet with or without a space after the
    // bullet character. ("· A) ..." middle-dot options are NOT bullets —
    // they stay inside their "Q1." item.)
    if (/^•\s*\S/.test(trimmed)) {
      flushPlain();
      bullets.push({ item: trimmed.replace(/^•\s*/, ''), raw: trimmed });
      continue;
    }
    // A "* " asterisk bullet line ("* TWAIN ki full form wala MCQ.") is
    // a bullet. ("*Short question*" has no space after the asterisk, so
    // it is a section label, not a bullet.)
    if (/^\*\s+[A-Za-z"'(]/.test(trimmed)) {
      flushPlain();
      bullets.push({ item: trimmed.replace(/^\*\s+/, ''), raw: trimmed });
      continue;
    }
    if (DASH_BULLET_RE.test(trimmed) && !isMathDashLine(trimmed)) {
      // A dash line that is a maths line ("- lambda^3 + 5 lambda^2 - 9
      // lambda + 6 = 0", "- dy/dx + y = -2x^2") is an equation step, not a
      // bullet. A real method step ("- Write the augmented matrix ...",
      // "- If no such row appears, the system is consistent ...") starts
      // with a sentence word, not a bare identifier followed by an
      // operator.
      flushPlain();
      bullets.push({ item: trimmed.replace(/^-\s+/, ''), raw: trimmed });
      continue;
    }
    flushBullets();
    plain.push(line);
  }
  flushPlain();
  flushBullets();
  return items;
}

export function formatReviewBlocks(value) {
  const text = String(value || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return [];
  const blocks = [];
  let open = null; // currently open "Additional answers" section
  const pushBlock = (b) => { if (open) open.blocks.push(b); else blocks.push(b); };
  const closeOpen = () => { if (open) { blocks.push(open); open = null; } };
  // One non-code chunk through the section/line pipeline.
  const processChunk = (chunk) => {
    for (const seg of splitSections(chunk)) {
      const items = splitStructuredLines(seg.text, seg.title != null);
      if (seg.title == null) {
        for (const item of items) {
          if (item.kind === 'sectionStart') {
            closeOpen();
            open = { kind: 'section', title: item.title, blocks: [] };
            continue;
          }
          pushBlock(item);
        }
        continue;
      }
      // Inside a labelled section a lone "1. ..." is unambiguously a list item.
      // An MCQs section with no numbered items is usually one
      // fill-in-the-blank stem per sentence — show it as bullets, not a blob.
      if (seg.title === 'MCQs' && items.length === 1 && items[0].kind === 'paragraph') {
        const sentences = splitMcqSentences(items[0].text);
        if (sentences && sentences.length >= 2) {
          closeOpen();
          blocks.push({ kind: 'section', title: seg.title, blocks: [{ kind: 'bullets', items: sentences }] });
          continue;
        }
      }
      // A labelled section may still hold question headings / dash bullets
      // (a solved paper filed under "Short Questions:") — wrap the line-pass
      // result in the labelled section. A sectionStart inside it breaks out
      // into its own section.
      let section = { kind: 'section', title: seg.title, blocks: [] };
      for (const item of items) {
        if (item.kind === 'sectionStart') {
          if (section.blocks.length) blocks.push(section);
          section = null;
          closeOpen();
          open = { kind: 'section', title: item.title, blocks: [] };
          continue;
        }
        if (section) section.blocks.push(item);
        else pushBlock(item);
      }
      if (section && section.blocks.length) blocks.push(section);
    }
  };
  if (!text.includes('```')) {
    processChunk(text);
  } else {
    // Multiline code blocks (```) must keep their original indentation —
    // never split a list inside code. Split the text on fence lines:
    // code segments render verbatim as paragraphs, non-code segments go
    // through the normal pipeline. Fence lines themselves are not shown.
    // A single-backtick line ("`cpp") is not a fence. An unclosed fence
    // leaves the rest as code (verbatim), never list-split.
    const lines = text.split('\n');
    let buf = [];
    let inCode = false;
    const flushBuf = () => {
      const chunk = buf.join('\n').trim();
      buf = [];
      if (!chunk) return;
      if (inCode) pushBlock({ kind: 'paragraph', text: chunk });
      else processChunk(chunk);
    };
    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        flushBuf();
        inCode = !inCode;
        continue;
      }
      buf.push(line);
    }
    flushBuf();
  }
  closeOpen();
  return blocks;
}

// Sentence-splitting for an explicit MCQs section with no numbered items:
// each sentence is typically one fill-in-the-blank MCQ stem. Plain
// experience paragraphs are NEVER split — only an MCQs section gets this.
// Guards: decimals ("3.5"), temperatures ("132°C") and years ("1950s")
// never split; a split needs a terminator followed by whitespace and a
// sentence start (capital, blank "___", quote or paren); known
// abbreviations ("etc.") never end a sentence; a run of 4+ dots is a blank
// marker and ends a stem even when the next stem starts lowercase ("is
// the essential ..."); a leading source note ("from ppts.") is its own
// line. Returns null when fewer than 2 sentences result (paragraph).
const SENTENCE_ABBREV = new Set(['etc', 'eg', 'ie', 'vs', 'mr', 'mrs', 'dr', 'st', 'fig', 'eq', 'al', 'dept', 'univ', 'no']);

function splitMcqSentences(text) {
  let rest = String(text || '').trim();
  const sentences = [];
  // Leading source note: "from ppts. is the application ..." — "from
  // ppts." says where the questions came from; it is not part of the
  // first stem.
  const note = rest.match(/^(from\s+[^\s.]+)\.\s+(?=[a-z])/i);
  if (note) {
    sentences.push(note[1] + '.');
    rest = rest.slice(note[0].length);
  }
  const isSentenceStart = (ch) => /[A-Z_"'(]/.test(ch || '');
  let last = 0;
  for (const m of rest.matchAll(/([.!?]+)(["')\]]*)\s+/g)) {
    const run = m[1];
    const dots = (run.match(/\./g) || []).length;
    const after = rest.slice(m.index + m[0].length);
    const next = after ? after[0] : '';
    const isBlankMarker = dots >= 4 && !/[!?]/.test(run);
    let split = false;
    if (isBlankMarker) {
      // A blank marker ends a stem whatever follows, unless the dots sit
      // inside parens ("... )") or the text simply continues.
      if (next && !/[\])]/.test(next)) split = true;
    } else if (isSentenceStart(next)) {
      // A single terminator (or short ellipsis) ends a sentence — unless
      // the word before it is an abbreviation ("etc. (food technology).").
      const beforeWord = (rest.slice(0, m.index).match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/) || [])[1] || '';
      if (!SENTENCE_ABBREV.has(beforeWord.replace(/\./g, '').toLowerCase())) split = true;
    }
    if (!split) continue;
    const end = m.index + run.length + m[2].length;
    const sentence = rest.slice(last, end).trim();
    if (sentence) sentences.push(sentence);
    last = m.index + m[0].length;
  }
  const tail = rest.slice(last).trim();
  if (tail) sentences.push(tail);
  return sentences.length >= 2 ? sentences : null;
}

function blockToText(block) {
  if (block.kind === 'paragraph') return block.text;
  if (block.kind === 'heading') return block.text;
  if (block.kind === 'bullets') {
    return block.items.map((item) => '• ' + item).join('\n');
  }
  if (block.kind === 'list') {
    return block.items.map((item, i) => (block.q
      ? 'Q' + (block.start + i) + ': ' + item
      : (block.start + i) + '. ' + item)).join('\n');
  }
  // Canonical section labels print as "MCQs:" / "Short Questions:"; an
  // appendix title ("Additional answers from a second review (1:00 PM
  // check)") is already a complete line and prints as-is, without a colon.
  const title = SECTION_LABEL_TITLES.has(block.title) ? block.title + ':' : block.title;
  return title + '\n' + block.blocks.map(blockToText).join('\n');
}

// Titles that are section labels (printed with a trailing colon in the
// share text). Any other section title is an appendix line printed as-is.
const SECTION_LABEL_TITLES = new Set(['MCQs', 'Subjective', 'Objective', 'Objectives', 'Short Questions', 'Long Questions']);

// Plain-text form: same words, one numbered item per line, labelled
// sections. Used for the WhatsApp share / copy text.
export function formatReviewText(value) {
  const blocks = formatReviewBlocks(value);
  if (!blocks.length) return String(value || '').trim();
  return blocks.map(blockToText).join('\n\n');
}
