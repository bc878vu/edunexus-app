import { examReviewText, formatExamDate, formatExamTime, whatsAppReviewUrl, safePaperUrl, reviewPhotoUrl, EXAM_REVIEW_URL, EDUNEXUS_WHATSAPP_GROUP } from './examReviewFormat';

const example = {
  subject: 'CS101', term: 'finalterm', semester: 'Spring 2026',
  examDate: '2026-07-29', examTime: '12:30',
  sharedBy: 'Hifza', summary: 'I revised the handouts and found the general preparation useful.'
};

test('formats a student review with EduNexus branding and no trailing WhatsApp link', () => {
  const text = examReviewText(example);
  expect(text).toContain('📖 *Course Code:* CS101');
  expect(text).toContain('📚 *Exam:* Finalterm (Spring 2026)');
  expect(text).toContain('📅 *Date:* 29-07-2026');
  expect(text).toContain('🕐 *Time:* 12:30 PM');
  expect(text).toContain('👤 *Shared by:* Hifza');
  expect(text).toContain('*Paper Content:*');
  expect(text).toContain('> EduNexus');
  expect(text).toContain(EXAM_REVIEW_URL);
  expect(text).not.toContain(EDUNEXUS_WHATSAPP_GROUP);
  expect(text.trimEnd().endsWith(EXAM_REVIEW_URL)).toBe(true);
  expect(text.indexOf('Paper Content')).toBeLessThan(text.indexOf('Share Your Paper Review Here'));
});

test('legacy approved reviews without semester or time do not invent values', () => {
  const text = examReviewText({subject:'CS201', term:'midterm', examDate:'2025-12-09', summary:'Previous review text'});
  expect(text).toContain('📚 *Exam:* Midterm');
  expect(text).toContain('👤 *Shared by:* Student');
  expect(text).not.toContain('*Time:*');
  expect(text).not.toContain('undefined');
});

test('date and time convert for display with noon, midnight and leading zeros', () => {
  expect(formatExamDate('2026-07-29')).toBe('29-07-2026');
  expect(formatExamTime('00:05')).toBe('12:05 AM');
  expect(formatExamTime('12:30')).toBe('12:30 PM');
  expect(formatExamTime('23:09')).toBe('11:09 PM');
  expect(formatExamTime('12:70')).toBe('');
});

test('WhatsApp URL safely encodes the copy text plus the channel and group links', () => {
  const url = whatsAppReviewUrl({...example, summary:'Topics & handouts #1'});
  expect(url.startsWith('https://api.whatsapp.com/send?text=')).toBe(true);
  const text = decodeURIComponent(url.split('?text=')[1]);
  // The message starts with the exact copy text and ends with the
  // channel + group links (Boss order 2026-12-07).
  expect(text.startsWith(examReviewText({...example, summary:'Topics & handouts #1'}))).toBe(true);
  expect(text.endsWith('\n\nJoin our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45\nJoin our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2')).toBe(true);
});

test('a run-on numbered review is shared as a clean list, not raw data', () => {
  const raw = '1.How many attributes are mentioned?(6) 2 Assalam-o-Alaikum ka tarjuma. (May Allah Bless you) 3.Proportion of Ushr on rain fed land. (10% or 1/10)';
  const text = examReviewText({...example, summary: raw});
  expect(text).toContain('1. How many attributes are mentioned?(6)\n2. Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)\n3. Proportion of Ushr on rain fed land. (10% or 1/10)');
  expect(text).not.toContain('1.How many attributes are mentioned?(6) 2 Assalam');
  const shared = decodeURIComponent(whatsAppReviewUrl({...example, summary: raw}).split('?text=')[1]);
  expect(shared).toContain('1. How many attributes are mentioned?(6)\n2. Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)');
  expect(shared.endsWith('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2')).toBe(true);
});

test('MCQ and subjective sections are labelled in the shared text', () => {
  const raw = 'Short Questions: Q1: Which model is most expensive? Q2: How many types of backup are there? Long Questions: Q1: Fill the comparison table.';
  const text = examReviewText({...example, summary: raw});
  expect(text).toContain('Short Questions:\nQ1: Which model is most expensive?\nQ2: How many types of backup are there?');
  expect(text).toContain('Long Questions:\nQ1: Fill the comparison table.');
});

test('only EduNexus Firebase paper links appear in review copies', () => {
  const url = 'https://firebasestorage.googleapis.com/v0/b/edunexus-live-e0b84.firebasestorage.app/o/exam-papers%2Fabc%2Fid%2Fpaper.pdf?alt=media';
  const shared = {...example, paperPath:'exam-papers/abc/id/paper.pdf', paperUrl:url};
  expect(safePaperUrl(shared)).toBe(url);
  expect(examReviewText(shared)).toContain('*Shared paper:*');
  expect(examReviewText(shared)).toContain(url);
  expect(safePaperUrl({...shared, paperUrl:'javascript:alert(1)'})).toBe('');
  expect(safePaperUrl({...shared, paperUrl:'https://example.com/not-a-paper'})).toBe('');
  expect(examReviewText({...shared, paperUrl:'https://example.com/not-a-paper'})).not.toContain('*Shared paper:*');
});

test('watermarked review photos never leak a raw storage URL into share text', () => {
  const path = 'guest-covers/review-123e4567-e89b-12d3-a456-426614174000.jpg';
  const url = 'https://cprpndovdfnkvekewstv.supabase.co/storage/v1/object/public/edunexus-public-files/' + path;
  const shared = {...example, id:'abc123', paperPath:path, paperUrl:url};
  expect(safePaperUrl(shared)).toBe(url);
  expect(reviewPhotoUrl(shared)).toBe(url);
  // The photo itself travels as a file / og:image, not as a text link.
  expect(examReviewText(shared)).not.toContain('*Shared photo:*');
  expect(examReviewText(shared)).not.toContain(url);
  expect(examReviewText(shared)).not.toContain('supabase.co');
  expect(examReviewText(shared)).toContain('https://edunexus-app.vercel.app/r/');
  const wa = decodeURIComponent(whatsAppReviewUrl(shared).split('?text=')[1]);
  expect(wa).not.toContain(url);
  // Mismatched host or path must not pass.
  expect(safePaperUrl({...shared, paperUrl:'https://example.com/storage/v1/object/public/edunexus-public-files/' + path})).toBe('');
  expect(safePaperUrl({...shared, paperPath:'guest-covers/other.jpg'})).toBe('');
  expect(reviewPhotoUrl({...example, paperPath:'exam-papers/abc/id/paper.pdf', paperUrl:url})).toBe('');
});

test('clean review photos (watermark applied only on share/download) are recognised', () => {
  const path = 'guest-covers/review-clean-123e4567-e89b-12d3-a456-426614174000.jpg';
  const url = 'https://cprpndovdfnkvekewstv.supabase.co/storage/v1/object/public/edunexus-public-files/' + path;
  const shared = {...example, id:'abc123', paperPath:path, paperUrl:url};
  expect(safePaperUrl(shared)).toBe(url);
  expect(reviewPhotoUrl(shared)).toBe(url);
  expect(examReviewText(shared)).not.toContain(url);
  expect(examReviewText(shared)).not.toContain('supabase.co');
});
