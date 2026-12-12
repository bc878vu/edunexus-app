import { formatReviewText, stripReviewLeadIns } from './reviewTextFormat';

export const EXAM_REVIEW_URL = 'https://edunexus-app.vercel.app/paper-reviews';
export const EDUNEXUS_WHATSAPP_GROUP = 'https://wa.me/923098851445?text=Hello%21%20I%20came%20from%20the%20EduNexus%20website.%20I%20need%20information%20about%20VU%20study%20material.';
// WhatsApp channel + group attached to every shared review message (Boss
// orders 2026-12-07): appended by whatsAppReviewUrl only — the stored
// review texts stay verbatim. examReviewText formats the body for display
// and sharing (one numbered item per line, labelled sections) without
// changing any stored text — see reviewTextFormat.js.
export const EDUNEXUS_WHATSAPP_CHANNEL = 'https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45';
export const EDUNEXUS_WHATSAPP_GROUP_INVITE = 'https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2';

// Short review codes: a deterministic 7-char base36 (FNV-1a hash) of the
// review id, e.g. https://edunexus-app.vercel.app/r/xxxxxxx — far shorter
// than the full /paper-reviews/<id> URL, but it still previews the review:
// the vercel.json bot rewrite sends /r/<code> to the OG handler, which
// resolves the code (api/resource-data.mjs), and the hub resolves it to the
// full review id for the highlight (ExamPaperCommunity). This exact function
// runs in all three places, so all copies must stay identical.
export const shortReviewCode = (id) => {
  let h = 0x811c9dc5;
  const s = String(id || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36).padStart(7, '0');
};

export const formatExamDate = (iso) => {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? match[3] + '-' + match[2] + '-' + match[1] : 'Not provided';
};

export const formatExamTime = (value) => {
  const match = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return '';
  const hour = Number(match[1]);
  return String(hour % 12 || 12) + ':' + match[2] + (hour >= 12 ? ' PM' : ' AM');
};

// Only link to a hosted paper file in EduNexus storage: legacy Firebase
// Storage papers, or a review photo uploaded to the Supabase public bucket
// under guest-covers/review-*.jpg (watermarked at upload time).
export const safePaperUrl = (review) => {
  const path = String(review?.paperPath || '');
  try {
    const url = new URL(review?.paperUrl || '');
    if (url.protocol !== 'https:') return '';
    if (path.startsWith('exam-papers/') && url.hostname === 'firebasestorage.googleapis.com' &&
      url.pathname.startsWith('/v0/b/edunexus-live-e0b84.firebasestorage.app/o/')) return url.href;
    if (/^guest-covers\/review-[a-z0-9-]+\.jpg$/.test(path) &&
      url.hostname === 'cprpndovdfnkvekewstv.supabase.co' &&
      url.pathname === '/storage/v1/object/public/edunexus-public-files/' + path) return url.href;
    return '';
  } catch (_) { return ''; }
};

// A review photo (vs a legacy paper file): shown as an image on the card.
export const reviewPhotoUrl = (review) =>
  String(review?.paperPath || '').startsWith('guest-covers/review-') ? safePaperUrl(review) : '';

export const examReviewText = (review) => {
  const course = String(review.subject || '').trim().toUpperCase() || 'Not provided';
  const term = review.term === 'midterm' ? 'Midterm' : review.term === 'finalterm' ? 'Finalterm' : 'Exam';
  const semester = String(review.semester || '').trim();
  const name = String(review.sharedBy || '').trim() || 'Student';
  const time = formatExamTime(review.examTime);
  // The share/copy text carries the SAME formatted review as the card:
  // run-on numbered items become one question per line, MCQ/subjective
  // sections are labelled. Stored text is never changed — this is
  // display-time formatting only (Boss order 2026-12-07: "raw data na bny").
  const body = formatReviewText(stripReviewLeadIns(String(review.summary || '').trim())) || 'No experience provided.';
  const topics = String(review.topics || '').trim();
  return [
    '📖 *Course Code:* ' + course,
    '',
    '📚 *Exam:* ' + term + (semester ? ' (' + semester + ')' : ''),
    '📅 *Date:* ' + formatExamDate(review.examDate),
    ...(time ? ['🕐 *Time:* ' + time] : []),
    '👤 *Shared by:* ' + name,
    '',
    '*Paper Content:*',
    '> EduNexus',
    ...(topics ? ['*Main Topics:* ' + topics] : []),
    body,
    // A review photo is shared as the actual image file (Web Share API)
    // and shown on the review page — never as a raw storage URL in the
    // share/copy text (Boss complaint 2026-12-12). Only a legacy paper
    // file keeps its link here.
    ...(safePaperUrl(review) && !reviewPhotoUrl(review) ? ['', '*Shared paper:*', safePaperUrl(review)] : []),
    '> EduNexus',
    '',
    ...(review.id ? ['View this review 👇', 'https://edunexus-app.vercel.app/r/' + shortReviewCode(review.id), ''] : []),
    'Share Your Paper Review Here 👇',
    EXAM_REVIEW_URL
  ].join('\n');
};

export const whatsAppReviewUrl = (review) =>
  'https://api.whatsapp.com/send?text=' + encodeURIComponent(
    examReviewText(review) + '\n\nJoin our WhatsApp Channel: ' + EDUNEXUS_WHATSAPP_CHANNEL +
    '\nJoin our WhatsApp Group: ' + EDUNEXUS_WHATSAPP_GROUP_INVITE);
