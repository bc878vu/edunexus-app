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
//                     { kind: 'section', title, blocks }
// A list keeps the original numbering (start) and whether items were
// "Q1:" style (q) so the plain-text form re-renders identically.
// ---------------------------------------------------------------------------

const SECTION_DEFS = [
  { pattern: /^mcqs?$/i, title: 'MCQs' },
  { pattern: /^subjective$/i, title: 'Subjective' },
  { pattern: /^short\s+questions?$/i, title: 'Short Questions' },
  { pattern: /^long\s+questions?$/i, title: 'Long Questions' },
  { pattern: /^short$/i, title: 'Short Questions' },
  { pattern: /^long$/i, title: 'Long Questions' },
  // Students write the abbreviations "S/Q" and "L/Q" for the same sections.
  { pattern: /^s\/q$/i, title: 'Short Questions' },
  { pattern: /^l\/q$/i, title: 'Long Questions' },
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
  const re = /(MCQs?|Subjective|Short\s+Questions?|Long\s+Questions?|Short|Long|S\/Q|L\/Q)\s*:/gi;
  for (const m of s.matchAll(re)) {
    const before = s.slice(0, m.index);
    if (m.index === 0 || /[.!?]["')\]]?\s+$/.test(before)) {
      return { index: m.index, end: m.index + m[0].length, title: canonicalTitle(m[1]) };
    }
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
    const bare = line.trim().match(/^(MCQs?|Subjective|Short\s+Questions?|Long\s+Questions?|Short|Long|S\/Q|L\/Q)\s*:?\s*$/i);
    if (bare) { startSection(canonicalTitle(bare[1])); continue; }
    let rest = line;
    for (;;) {
      const h = nextColonHeader(rest);
      if (!h) { appendText(rest); break; }
      appendText(rest.slice(0, h.index));
      startSection(h.title);
      rest = rest.slice(h.end).trimStart();
    }
  }
  if (current.text.trim() !== '' || current.title !== null) segments.push(current);
  return segments;
}

// A numbered-item marker: "1.", "1)", "1 -", "1:", "Q1:", "Q1." — or a bare
// "1 " but only when the next word starts with a capital letter, so "2
// brothers" or "10% or 1/10" never split. A bare "1:" needs the item to
// start with a letter, quote or paren (see findMarkers), so times like
// "9:30 AM" never become items. A marker must be preceded by
// the start of the text, whitespace, or "(", so digits inside a larger
// number ("4096", "2026") never match. The separator does NOT consume the
// space after it: a rejected candidate such as "(6)" must not swallow the
// separator the next real marker ("2 Assalam") needs.
const MARKER_RE = /(^|[\s(])(Q\.?)?(\d{1,2})([.):]|\s+-\s+|\s+)(?=\s*[A-Za-z"'(0-9])/g;

function findMarkers(chunk) {
  const found = [];
  for (const m of chunk.matchAll(MARKER_RE)) {
    const sep = m[4];
    const q = Boolean(m[2]);
    const rest = chunk.slice(m.index + m[0].length);
    const after = (rest.match(/^\s*(\S)/) || [])[1] || '';
    // A bare "N:" marker is a list item only when the item starts with a
    // letter, quote or paren — never a digit, so times ("9:30 AM") and
    // years ("1: 2026") never become items. ("Q1:" already allows ":".)
    if (sep === ':' && !q && !/^[A-Za-z"'(/]/.test(after)) continue;
    if (/^\s+$/.test(sep) && !/^[A-Z]/.test(after)) continue;
    if (/^[0-9]/.test(after)) {
      // The item text starts with a number ("6)4 kilobytes", "8)1/2
      // fractional"): allow it only for ")" / ":" / "-" separators and
      // only when the number is followed by a space, "/" or the end —
      // so a decimal ("3.5") never becomes a marker. A parenthesised
      // number ("(6) 2 ...") is content, never a marker.
      if (m[1] === '(') continue;
      if (![')', ':', '-'].includes(sep.trim())) continue;
      if (!/^\d+(?:[\s/]|$)/.test(rest.replace(/^\s+/, ''))) continue;
    }
    found.push({
      pos: m.index + m[1].length,
      end: m.index + m[0].length,
      q,
      num: Number(m[3]),
    });
  }
  return found;
}

function validRunStart(chunk, pos) {
  if (pos === 0) return true;
  const before = chunk.slice(0, pos);
  return /(^|\n)\s*$/.test(before) || /[.!?]["')\]]?\s+$/.test(before);
}

// Group consecutive markers (1, 2, 3 … or Q1, Q2, Q3 …) into runs. A run
// needs at least 2 items and a valid start (text start, line start, or
// after a sentence terminator) — so "I have 2 brothers and 3 sisters"
// stays prose, while a real "1. ... 2. ... 3. ..." becomes a list.
// Inside a labelled section a lone "1. ..." is unambiguous, so a single
// item is a list there too (allowSingle).
function findListRuns(markers, chunk, allowSingle) {
  const runs = [];
  let run = [];
  const flush = () => {
    if (run.length >= 2 && validRunStart(chunk, run[0].pos)) runs.push(run);
    else if (allowSingle && run.length === 1 && validRunStart(chunk, run[0].pos)) runs.push(run);
    run = [];
  };
  for (const c of markers) {
    const last = run[run.length - 1];
    if (last && c.q === last.q && c.num === last.num + 1) run.push(c);
    else { flush(); run = [c]; }
  }
  flush();
  return runs;
}

const collapseWhitespace = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function splitNumberedLists(chunk, allowSingle = false) {
  const markers = findMarkers(chunk);
  const runs = findListRuns(markers, chunk, allowSingle);
  if (!runs.length) {
    const text = chunk.trim();
    return text ? [{ kind: 'paragraph', text }] : [];
  }
  const blocks = [];
  let cursor = 0;
  for (const run of runs) {
    const before = chunk.slice(cursor, run[0].pos).trim();
    if (before) blocks.push({ kind: 'paragraph', text: before });
    const lastMarker = run[run.length - 1];
    // The last item ends at the next candidate marker, a blank line, or
    // the chunk end — a trailing "4. Fourth" after a 1, 2 run must not be
    // swallowed into item 2.
    const nextIdx = markers.findIndex(m => m.pos > lastMarker.pos);
    const nextPos = nextIdx === -1 ? chunk.length : markers[nextIdx].pos;
    const restAfterLast = chunk.slice(lastMarker.end);
    const blank = restAfterLast.search(/\n\s*\n/);
    const lastEnd = Math.min(nextPos, blank === -1 ? chunk.length : lastMarker.end + blank);
    // A trailing note ("Tip: ...", "Note: ...") after the last item is a
    // closing paragraph, not part of the last question — cut the item at
    // the label so the note becomes trailing prose.
    let cutEnd = lastEnd;
    const label = restAfterLast.match(/([.!?]["')\]]?\s+)(Tip|Note|Important|Remember)\s*:/);
    if (label) {
      const labelPos = lastMarker.end + label.index + label[1].length;
      if (labelPos > lastMarker.end && labelPos < cutEnd) cutEnd = labelPos;
    }
    const items = run.map((marker, i) => {
      const end = i + 1 < run.length ? run[i + 1].pos : cutEnd;
      return collapseWhitespace(chunk.slice(marker.end, end));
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

export function formatReviewBlocks(value) {
  const text = String(value || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return [];
  // Multiline code blocks (```) must keep their original indentation —
  // never split a list inside code.
  if (text.includes('```')) return [{ kind: 'paragraph', text }];
  const blocks = [];
  for (const seg of splitSections(text)) {
    // Inside a labelled section a lone "1. ..." is unambiguously a list item.
    const inner = splitNumberedLists(seg.text, seg.title != null);
    if (seg.title == null) { blocks.push(...inner); continue; }
    // An MCQs section with no numbered items is usually one
    // fill-in-the-blank stem per sentence — show it as bullets, not a blob.
    if (seg.title === 'MCQs' && inner.length === 1 && inner[0].kind === 'paragraph') {
      const sentences = splitMcqSentences(inner[0].text);
      if (sentences && sentences.length >= 2) {
        blocks.push({ kind: 'section', title: seg.title, blocks: [{ kind: 'bullets', items: sentences }] });
        continue;
      }
    }
    blocks.push({ kind: 'section', title: seg.title, blocks: inner });
  }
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
  if (block.kind === 'bullets') {
    return block.items.map((item) => '• ' + item).join('\n');
  }
  if (block.kind === 'list') {
    return block.items.map((item, i) => (block.q
      ? 'Q' + (block.start + i) + ': ' + item
      : (block.start + i) + '. ' + item)).join('\n');
  }
  return block.title + ':\n' + block.blocks.map(blockToText).join('\n');
}

// Plain-text form: same words, one numbered item per line, labelled
// sections. Used for the WhatsApp share / copy text.
export function formatReviewText(value) {
  const blocks = formatReviewBlocks(value);
  if (!blocks.length) return String(value || '').trim();
  return blocks.map(blockToText).join('\n\n');
}
