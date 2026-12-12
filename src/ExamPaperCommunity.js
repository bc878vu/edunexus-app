import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { CalendarDays, CheckCircle2, ClipboardCopy, Clock3, Download, ExternalLink, FileText, GraduationCap, ImagePlus, MessageCircle, Send, Share2, ShieldAlert, Search, Users, BookOpen, X } from 'lucide-react';
import { db, auth } from './firebase-client';
import { signInAnonymously } from 'firebase/auth';
import { submitCommunityReview, listCommunityReviews, listLegacyReviews, countCommunityReviews, countLegacyReviews } from './db/examReviews';
import { supabase } from './db/_common.js';
import { examReviewText, formatExamDate, formatExamTime, safePaperUrl, reviewPhotoUrl, whatsAppReviewUrl, shortReviewCode, EDUNEXUS_WHATSAPP_CHANNEL, EDUNEXUS_WHATSAPP_GROUP_INVITE } from './examReviewFormat';
import { formatReviewBlocks, stripReviewLeadIns } from './reviewTextFormat';
import NotFoundHelp from './NotFoundHelp';
import RichContent from './RichContent';
import PaperReviewsSkeleton from './ExamPaperSkeleton';
import './exam-paper-community.css';

// Re-exported for the existing stripReviewLeadIns unit tests.
export { stripReviewLeadIns };

const REVIEW_WORD_LIMIT = 10000;
const REVIEW_CHAR_LIMIT = 300000;
const countReviewWords = (value) => String(value || '').trim().match(/\S+/gu)?.length || 0;
const ROOT = ['artifacts', 'edunexus-live', 'public', 'data'];
const col = (name) => collection(db, ...ROOT, name);
const REVIEW_COLLECTION = 'examCommunityReviews';
const LEGACY_COLLECTION = 'examReviews';
const safe = (value, max = 10000) => String(value == null ? '' : value).trim().slice(0, max);
const courseCode = (value) => safe(value, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
const validCourse = (value) => /^[A-Z]{2,5}[0-9]{2,4}[A-Z]?$/.test(value);
const dateValue = (value) => value && typeof value.toMillis === 'function' ? value.toMillis() : 0;
const todayLocal = () => {
  const d = new Date(), pad = (v) => String(v).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};
const SUBJECTS = ['BIO5101', 'BIO5105', 'CS101', 'CS201', 'CS301', 'CS302', 'CS304', 'CS401', 'CS403', 'CS510', 'CS511', 'CS601', 'CS604', 'CS610', 'ENG101', 'ENG201', 'MGT101', 'MGT111', 'MGT201', 'MGT611', 'MTH101', 'MTH202', 'MTH601', 'PHY101', 'STA301'];
const defaultForm = (subject, term) => ({
  subject: '', term, examDate: '', examTime: '', semesterSeason: 'Spring',
  semesterYear: new Date().getFullYear(), sharedBy: '', difficulty: 'moderate',
  topics: '', summary: ''
});
const readError = (error, name) => error?.code === 'permission-denied'
  ? name + ' cannot be loaded with the current database permissions. Please contact the site administrator.'
  : name + ' could not load. Check your connection and retry.';

// Optional review photo (Boss orders 2026-12-12): the picture is stored
// CLEAN — no watermark on the website or in the form preview ("asy
// watermark show na ho ok website pr"). ONE light diagonal "EduNexus"
// watermark is applied only when the photo is SHARED or DOWNLOADED
// ("JB pic review share Kry tb watermark apply ho or ya download pr").
// Upload still re-encodes in the browser (max 1600px JPEG), which strips
// EXIF metadata and guarantees a JPEG whatever the source format was.
// New clean uploads use the guest-covers/review-clean- prefix so they can
// be told apart from older guest-covers/review- photos, which already
// carry a burned-in watermark and must not get a second one on share.
const REVIEW_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const encodeReviewPhoto = (file, watermark) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    try {
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (watermark) {
        const fontSize = Math.max(36, Math.round(canvas.width / 9));
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(-Math.PI / 7);
        ctx.font = '700 ' + fontSize + 'px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillText('EduNexus', 3, 3);
        ctx.fillStyle = 'rgba(79,70,229,0.32)';
        ctx.fillText('EduNexus', 0, 0);
        ctx.restore();
      }
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        if (blob) resolve(blob); else reject(new Error('photo-encode-failed'));
      }, 'image/jpeg', 0.85);
    } catch (err) { URL.revokeObjectURL(url); reject(err); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('photo-decode-failed')); };
  img.src = url;
});
const uploadReviewPhoto = async (file) => {
  const blob = await encodeReviewPhoto(file, false);
  const path = 'guest-covers/review-clean-' + crypto.randomUUID() + '.jpg';
  const { error } = await supabase.storage.from('edunexus-public-files')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('edunexus-public-files').getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('photo-url-failed');
  return { paperName: safe(file.name, 95) || 'paper-photo.jpg', paperPath: path, paperUrl: data.publicUrl };
};
// Share/download ALWAYS hand out a watermarked copy (Boss complaint
// 2026-12-12: "download pr apply ni ho ra watermark na share pr"). The
// old clean/old prefix split skipped the mark for pre-clean photos —
// most of those carry no EduNexus mark at all, so nothing appeared.
// One clear-but-light diagonal mark is applied here every time; the
// stored photo stays clean on the website.
const watermarkedReviewPhotoBlob = async (review, photoUrl) => {
  const response = await fetch(photoUrl);
  if (!response.ok) throw new Error('Photo fetch failed');
  const blob = await response.blob();
  return encodeReviewPhoto(blob, true);
};
const saveBlobAsFile = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

function ReviewSubmission({ user, subject, term, onPublished }) {
  const [form, setForm] = useState(() => defaultForm(subject, term));
  const [agreed, setAgreed] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const photoRef = useRef(null);
  const clearPhoto = () => {
    if (photoPreview) { try { URL.revokeObjectURL(photoPreview); } catch (_) {} }
    setPhoto(null); setPhotoPreview('');
    if (photoRef.current) photoRef.current.value = '';
  };
  const onPhoto = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const ext = String(f.name || '').split('.').pop().toLowerCase();
    if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) || !String(f.type || '').startsWith('image/')) {
      setError('Please choose a picture file (JPG, PNG, WebP or GIF).'); e.target.value = ''; return;
    }
    if (f.size > REVIEW_PHOTO_MAX_BYTES) {
      setError('Picture must be 5MB or smaller.'); e.target.value = ''; return;
    }
    setError('');
    if (photoPreview) { try { URL.revokeObjectURL(photoPreview); } catch (_) {} }
    setPhoto(f); setPhotoPreview(URL.createObjectURL(f));
  };
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const listId = React.useId();
  const saving = useRef(false);
  useEffect(() => {
    setForm((prev) => ({ ...prev, term }));
  }, [subject, term]);
  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const publish = async (event) => {
    event.preventDefault();
    if (saving.current) return;
    setError(''); setNotice('');
    // Firestore rules validate against the Firebase Auth UID (request.auth.uid),
    // NOT the app-level user id (which may be a Supabase UID after the
    // Supabase-first migration). Always use the Firebase UID for the review's
    // userId and document ID, signing in anonymously if needed.
    // Supabase permits public review inserts. Do not block submission if
    // Firebase anonymous sign-in is unavailable; use an existing identity
    // where possible and a per-browser anonymous author key otherwise.
    let fbUid = auth.currentUser?.uid || user?.uid;
    if (!fbUid) {
      try {
        const cred = await signInAnonymously(auth);
        fbUid = cred.user.uid;
      } catch (_) {
        try {
          const key = 'edx-paper-review-author-id';
          fbUid = localStorage.getItem(key);
          if (!fbUid) {
            fbUid = 'guest-' + crypto.randomUUID();
            localStorage.setItem(key, fbUid);
          }
        } catch (_) {
          fbUid = 'guest-' + crypto.randomUUID();
        }
      }
    }
    const code = courseCode(form.subject);
    const name = safe(form.sharedBy, 60);
    const summary = String(form.summary || '');
    if (summary.length > REVIEW_CHAR_LIMIT || countReviewWords(summary) > REVIEW_WORD_LIMIT) {
      setError('Review must contain no more than 10,000 words and 300,000 characters.'); return;
    }
    const examMoment = new Date(form.examDate + 'T' + form.examTime + ':00');
    const futureExam = !Number.isFinite(examMoment.getTime()) || examMoment.getTime() > Date.now();
    if (!validCourse(code) || !form.examDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.examTime)
      || futureExam || name.length < 2 || summary.trim().length < 20 || summary.length > REVIEW_CHAR_LIMIT || countReviewWords(summary) > REVIEW_WORD_LIMIT
      || !['Spring', 'Fall', 'Summer'].includes(form.semesterSeason)
      || !Number.isInteger(Number(form.semesterYear)) || Number(form.semesterYear) < 2020
      || Number(form.semesterYear) > new Date().getFullYear() + 1 || !agreed) {
      setError('Complete the course, semester, your name, a completed exam date and time, at least 20 characters of feedback, and the academic-integrity confirmation.');
      return;
    }
    saving.current = true; setBusy(true);
    try {
      // Write through the Supabase-primary adapter (with Firestore fallback)
      // so the review appears in the app's listing, which reads Supabase first.
      // The Firebase UID is used for userId to satisfy Firestore rules.
      let photoFields = {};
      if (photo) {
        try { photoFields = await uploadReviewPhoto(photo); }
        catch (_) {
          setError('Your photo could not be uploaded. Check your connection and try again, or remove the photo and publish without it. Your review text is still here.');
          return;
        }
      }
      await submitCommunityReview({
        ...photoFields,
        userId: fbUid, subject: code, term: form.term,
        semester: form.semesterSeason + ' ' + form.semesterYear,
        examDate: form.examDate, examTime: form.examTime,
        examAt: examMoment,
        sharedBy: name, difficulty: form.difficulty,
        topics: safe(form.topics, 400), summary,
      });
      setNotice('Your review is now published. Students can read and share it below.');
      if (onPublished) onPublished(code, form.term);
      setForm((prev) => ({ ...defaultForm('', prev.term), semesterYear: prev.semesterYear }));
      setAgreed(false); clearPhoto();
    } catch (err) {
      const msg = String(err?.message || '');
      setError(msg.startsWith('duplicate:')
        ? 'You already shared a review for this course, exam type and date. Find it in the reviews below, or contact the site administrator to correct it. Your review text is still here.'
        : err?.code === 'permission-denied'
          ? 'Publishing is blocked by the live database rules. Please ask the site administrator to publish the updated Firestore review rules. Your review text is still here.'
          : err?.code === 'unavailable' || err?.code === 'deadline-exceeded'
            ? 'Connection to the review database failed. Check your internet connection and try again; your text is still here.'
            : 'The review could not be published (' + safe(err?.code || msg.slice(0, 50) || 'unexpected error', 50) + '). Please try again; your text is still here.');
    } finally { saving.current = false; setBusy(false); }
  };
  return <section className="edx-paper-submit" aria-labelledby="edx-paper-share-title">
    <div className="edx-paper-submit-head"><span className="edx-paper-kicker"><BookOpen size={15} /> Share your experience</span><h2 id="edx-paper-share-title">How was your paper?</h2>
      <p>Help other students prepare. Write about a completed exam, the topics you remember and what helped you study. Your review appears as soon as you publish it.</p>
      <div className="edx-paper-info"><CheckCircle2 size={15} /> Your review appears right away</div>
    </div>
    <form className="edx-paper-form" onSubmit={publish}>
      <div className="edx-paper-fields">
        <label>Course code <input required list={listId} maxLength={12} placeholder="e.g. CS101" value={form.subject} onChange={(e) => update('subject', courseCode(e.target.value))} /><datalist id={listId}>{SUBJECTS.map((item) => <option key={item} value={item} />)}</datalist></label>
        <label>Exam type <select value={form.term} onChange={(e) => update('term', e.target.value)}><option value="finalterm">Finalterm</option><option value="midterm">Midterm</option></select></label>
        <label>Semester <select value={form.semesterSeason} onChange={(e) => update('semesterSeason', e.target.value)}><option>Spring</option><option>Fall</option><option>Summer</option></select></label>
        <label>Semester year <input required type="number" min="2020" max={new Date().getFullYear() + 1} value={form.semesterYear} onChange={(e) => update('semesterYear', e.target.value)} /></label>
        <label><CalendarDays size={15} /> Exam date <input type="date" required max={todayLocal()} value={form.examDate} onChange={(e) => update('examDate', e.target.value)} /></label>
        <label><Clock3 size={15} /> Exam time <input type="time" required value={form.examTime} onChange={(e) => update('examTime', e.target.value)} /></label>
        <label>Shared by (display name) <input required minLength={2} maxLength={60} autoComplete="nickname" placeholder="Your name or preferred display name" value={form.sharedBy} onChange={(e) => update('sharedBy', e.target.value)} /></label>
        <label>Exam difficulty <select value={form.difficulty} onChange={(e) => update('difficulty', e.target.value)}><option value="easy">Easy</option><option value="moderate">Moderate</option><option value="challenging">Challenging</option></select></label>
        <label className="edx-paper-full">Main topics (optional) <input maxLength={400} placeholder="e.g. important definitions, lecture topics or general preparation tips" value={form.topics} onChange={(e) => update('topics', e.target.value)} /></label>
        <label className="edx-paper-full">Your paper experience and study tips <textarea required minLength={20} maxLength={REVIEW_CHAR_LIMIT} rows={10} placeholder="What topics came up? What would you suggest other students revise?" value={form.summary} onChange={(e) => update('summary', e.target.value)} /><span className="edx-paper-count">{countReviewWords(form.summary).toLocaleString()} / 10,000 words</span></label>
        <div className="edx-paper-full edx-paper-photo-field">
          <span className="edx-paper-photo-label"><ImagePlus size={15} /> Paper photo (optional)</span>
          {photoPreview
            ? <div className="edx-paper-photo-preview"><img src={photoPreview} alt="Your paper photo preview" /><button type="button" onClick={clearPhoto} aria-label="Remove photo"><X size={16} /></button></div>
            : <label className="edx-paper-photo-pick">Add a photo of your paper questions<input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={onPhoto} /></label>}
          <span className="edx-paper-photo-hint">JPG, PNG, WebP or GIF, up to 5MB. The photo is shown clean on EduNexus; a light EduNexus watermark is added only when it is shared or downloaded.</span>
        </div>
      </div>
      <label className="edx-paper-consent"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I have completed this exam, and my review does not disclose confidential or active examination material. I understand that my display name and review will be publicly visible.</span></label>
      {error && <div className="edx-paper-alert" role="alert">{error}</div>}
      {notice && <div className="edx-paper-success" role="status"><CheckCircle2 size={18} /> {notice} <a href="#edx-paper-feed">View reviews</a></div>}
      <button className="edx-paper-publish" type="submit" disabled={busy || !agreed}><Send size={18} /> {busy ? 'Publishing your review…' : 'Share my paper experience'}</button>
      {!agreed && <p className="edx-paper-hint">Tick the confirmation above to share your review.</p>}
    </form>
  </section>;
}

 // Render user text as React text nodes, preserving whitespace and linking only safe URLs.
const reviewUrlPattern = /https?:\/\/[^\s<>"']+/gi;
function renderReviewContent(value) {
  // Multiline code needs one continuous block to preserve its original indentation.
  if (String(value || '').includes(String.fromCharCode(96).repeat(3))) return <RichContent value={value}/>;
  return String(value || '').split('\n').map((line, lineIndex) => {
    const parts = [];
    let offset = 0;
    for (const match of line.matchAll(reviewUrlPattern)) {
      parts.push(<RichContent key={'text-'+offset} value={line.slice(offset, match.index)}/>);
      const raw = match[0];
      const url = raw.replace(/[.,;!?)]*$/, '');
      parts.push(<a key={match.index} href={url} target="_blank" rel="noopener noreferrer nofollow ugc">{url}</a>);
      parts.push(raw.slice(url.length));
      offset = match.index + raw.length;
    }
    parts.push(<RichContent key={'tail-'+offset} value={line.slice(offset)}/>);
    return <React.Fragment key={lineIndex}>{lineIndex > 0 && <br />}{parts}</React.Fragment>;
  });
}

// Render a formatted review (see reviewTextFormat.js): prose as paragraphs,
// numbered runs as a real ordered list (one question per line), unnumbered
// MCQ sentences as a bulleted list, labelled sections with their own list.
// The same words appear in the share text.
function renderReviewBlocks(blocks) {
  return (blocks || []).map((block, index) => {
    if (block.kind === 'bullets') {
      return <ul key={index} className="edx-paper-bullets">{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderReviewContent(item)}</li>)}</ul>;
    }
    if (block.kind === 'list') {
      return <ol key={index} start={block.start} className="edx-paper-list">{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderReviewContent(item)}</li>)}</ol>;
    }
    if (block.kind === 'heading') {
      return <div key={index} className="edx-paper-subhead">{renderReviewContent(block.text)}</div>;
    }
    if (block.kind === 'section') {
      return <div key={index} className="edx-paper-section"><strong className="edx-paper-section-title">{block.title}</strong>{renderReviewBlocks(block.blocks)}</div>;
    }
    return <p key={index}>{renderReviewContent(block.text)}</p>;
  });
}

function ReviewCard({ review, user, highlight }) {
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => { if (highlight && cardRef.current) { try { cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} } }, [highlight]);
  const text = useMemo(() => examReviewText(review), [review]);
  const displayBlocks = useMemo(() => formatReviewBlocks(stripReviewLeadIns(review.summary)), [review.summary]);
  const shareLink = useMemo(() => whatsAppReviewUrl(review), [review]);
  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setNotice('Copied with EduNexus branding, the review link and your WhatsApp group link.');
    } catch (_) { setNotice('Copy was blocked by the browser. Try WhatsApp Share or allow clipboard permission.'); }
  };
  // Share on WhatsApp: when the review has a photo and the device can
  // share files (Web Share API), send the ACTUAL photo as an attachment
  // with the review text as caption (Boss order 2026-12-12: "Real puri
  // photo ay share ma"). The stored photo is clean on the website, so
  // the single light EduNexus watermark is applied here, at share time.
  // Otherwise (desktop / no file-share support / fetch failure) fall back
  // to the WhatsApp text link, which carries the short review link only —
  // never the raw storage URL.
  const share = async () => {
    const photo = reviewPhotoUrl(review);
    const caption = text + '\n\nJoin our WhatsApp Channel: ' + EDUNEXUS_WHATSAPP_CHANNEL +
      '\nJoin our WhatsApp Group: ' + EDUNEXUS_WHATSAPP_GROUP_INVITE;
    if (photo) {
      try {
        const blob = await watermarkedReviewPhotoBlob(review, photo);
        const filename = 'edunexus-' + (safe(review.subject, 12) || 'paper') + '-review.jpg';
        const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
        if (typeof navigator !== 'undefined' && navigator.canShare && navigator.share &&
            navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text: caption });
          return;
        }
        // No file-share support: hand over the WATERMARKED photo as a
        // download and copy the caption, so it can be attached manually
        // in WhatsApp — never a clean photo, never just a text link.
        saveBlobAsFile(blob, filename);
        try { await navigator.clipboard?.writeText(caption); } catch (_) {}
        setNotice('Watermarked photo downloaded and review text copied — attach the photo in WhatsApp and paste the text.');
        return;
      } catch (error) {
        if (error && error.name === 'AbortError') return; // user cancelled the share sheet
        setNotice('Photo share failed. Use Download photo, then attach it in WhatsApp.');
        return;
      }
    }
    window.open(shareLink, '_blank', 'noopener,noreferrer');
  };
  // Download / full-size view: the website shows the photo clean, so
  // both hand out the watermarked version (older photos already carry
  // the mark and are handed out as stored).
  const downloadPhoto = async () => {
    const photo = reviewPhotoUrl(review);
    if (!photo) return;
    try {
      const blob = await watermarkedReviewPhotoBlob(review, photo);
      saveBlobAsFile(blob, 'edunexus-' + (safe(review.subject, 12) || 'paper') + '-review.jpg');
      setNotice('Watermarked photo downloaded.');
    } catch (_) { setNotice('Photo download failed. Check your connection and retry.'); }
  };
  const openPhoto = async (event) => {
    event.preventDefault();
    const photo = reviewPhotoUrl(review);
    if (!photo) return;
    const win = window.open('', '_blank');
    try {
      const blob = await watermarkedReviewPhotoBlob(review, photo);
      const url = URL.createObjectURL(blob);
      if (win) { win.opener = null; win.location = url; }
      else window.location = url;
    } catch (_) {
      if (win) win.close();
      setNotice('Photo could not be prepared. Check your connection and retry.');
    }
  };
  const report = async () => {
    if (!user?.uid || working) { setNotice('Please sign in before reporting a review.'); return; }
    setWorking(true);
    try {
      await addDoc(col('feedback'), {
        userId: user.uid, category: 'exam-review-report',
        reviewId: review.id, reviewCollection: review.collectionName,
        reason: 'Please check this public exam review for inappropriate or confidential content.',
        createdAt: serverTimestamp()
      });
      setNotice('Thanks for your report. We will review it.');
    } catch (_) { setNotice('Report could not be sent. Please try again.'); }
    finally { setWorking(false); }
  };
  const legacy = review.collectionName === LEGACY_COLLECTION;
  const paperUrl = safePaperUrl(review);
  const photoUrl = reviewPhotoUrl(review);
  return <article ref={cardRef} id={'edx-review-' + review.id} className="edx-paper-card" style={highlight ? { outline: '3px solid #6366f1', outlineOffset: '2px' } : undefined}>
    <div className="edx-paper-card-head"><div className="edx-paper-course"><GraduationCap size={18} /><strong>{safe(review.subject, 12)}</strong><span>{review.term === 'midterm' ? 'Midterm' : 'Finalterm'}{review.semester ? ' · ' + safe(review.semester, 20) : ''}</span></div><span className="edx-paper-chip">{legacy ? 'Previous paper' : 'Shared experience'}</span>{highlight && <span className="edx-paper-chip">🔗 Linked review</span>}</div>
    <div className="edx-paper-card-meta"><span><CalendarDays size={15} /> {formatExamDate(review.examDate)}</span>{review.examTime && <span><Clock3 size={15} /> {formatExamTime(review.examTime)}</span>}<span><Users size={15} /> {safe(review.sharedBy, 60) || 'Student'}</span><span className="edx-paper-difficulty">{safe(review.difficulty, 20) || 'Unrated'}</span></div>
    <div className="edx-paper-content">{renderReviewBlocks(displayBlocks)}{photoUrl
      ? <a className="edx-paper-photo" href={photoUrl} target="_blank" rel="noopener noreferrer" onClick={openPhoto}><img src={photoUrl} alt={'Paper shared by ' + (safe(review.sharedBy, 60) || 'a student')} loading="lazy" /></a>
      : paperUrl && <a className="edx-paper-file-link" href={paperUrl} target="_blank" rel="noopener noreferrer"><FileText size={16}/> View shared paper ({safe(review.paperName,95) || 'PDF or image'}) <ExternalLink size={14}/></a>}</div>
    <div className="edx-paper-card-bottom"><div className="edx-paper-card-actions"><button type="button" onClick={copy} className="edx-paper-copy"><ClipboardCopy size={16} /> Copy</button><button type="button" onClick={share} className="edx-paper-whatsapp"><Share2 size={16} /> Share on WhatsApp</button>{photoUrl && <button type="button" onClick={downloadPhoto} className="edx-paper-copy"><Download size={16} /> Download photo</button>}</div></div>
    <div className="edx-paper-card-secondary"><button type="button" onClick={report} disabled={working}><ShieldAlert size={14} /> Report</button></div>
    {notice && <p className="edx-paper-notice" role="status">{notice}</p>}
  </article>;
}



// Share-all queue persistence (mobile return-to-page): on mobile Chrome the
// tab is often evicted/reloaded while the user is in the WhatsApp app, which
// wipes React state and the queue panel with it — the user would come back
// to review 1 with no way forward. The queue (review ids in order +
// position) is therefore saved in sessionStorage on every step and restored
// on mount. sessionStorage is tab-scoped: it survives reloads of this tab
// but never leaks into another tab. If storage is unavailable the in-memory
// queue still works for the current session.
const SHARE_QUEUE_KEY = 'edx-paper-share-queue-v1';
const readShareQueue = () => {
  try {
    const raw = window.sessionStorage.getItem(SHARE_QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.ids) || !parsed.ids.every(id => typeof id === 'string') || !Number.isFinite(parsed.index)) return null;
    return { ids: parsed.ids, index: Math.max(0, parsed.index) };
  } catch (_) { return null; }
};
const saveShareQueue = (ids, index) => {
  try { window.sessionStorage.setItem(SHARE_QUEUE_KEY, JSON.stringify({ ids, index })); } catch (_) { /* in-memory queue still works */ }
};
const clearShareQueue = () => {
  try { window.sessionStorage.removeItem(SHARE_QUEUE_KEY); } catch (_) { /* already gone */ }
};

export default function ExamPaperCommunity({ user, subject, term, onPublished, highlightReviewId, highlightShortCode }) {
  const [community, setCommunity] = useState([]);
  const [legacy, setLegacy] = useState([]);
  const [totalCount, setTotalCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [browseSubject, setBrowseSubject] = useState('');
  const [allSubjects, setAllSubjects] = useState(true);
  const [browseTerm, setBrowseTerm] = useState('all');
  const [reviewSearch, setReviewSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  // Bulk WhatsApp sharing ("Share all"): a snapshot of the currently shown
  // reviews plus the position in it. Null when no queue is running.
  const [shareList, setShareList] = useState(null);
  const [shareIndex, setShareIndex] = useState(0);
  const [shareDone, setShareDone] = useState(false);
  // A queue saved before the tab was reloaded (user returning from
  // WhatsApp); resolved to review objects once the feed loads — see the
  // restore effect below.
  const [restoredShare, setRestoredShare] = useState(() => readShareQueue());
  useEffect(() => {
    let active = true;
    setCommunity([]); setLegacy([]); setTotalCount(null); setLoading(true); setErrors([]);
    const pending = { community:true, legacy:true };
    const done = key => {
      pending[key] = false;
      if (active && !pending.community && !pending.legacy) setLoading(false);
    };
    // Load reviews via the Supabase-primary adapter (with Firestore fallback),
    // so newly published reviews appear immediately.
    const observe = async (name, setItems, key) => {
      try {
        let items;
        if (name === REVIEW_COLLECTION) {
          // Community reviews: Supabase-primary via adapter, newest
          // submissions first so newly published reviews surface at the top
          // instead of being buried under the 200-item window.
          items = (await listCommunityReviews({ activeOnly: true, limit: 200, order: 'created_at' })).map(r => ({ ...r, collectionName: name }));
        } else {
          // Legacy published reviews use the same Supabase-primary adapter.
          items = (await listLegacyReviews({ limit: 200 })).map(r => ({ ...r, collectionName: name })).filter(r => r.isActive !== false);
        }
        if (!active) return;
        setItems(items);
        setErrors(prev => prev.filter(entry=>entry.key!==key));
        done(key);
      } catch (err) {
        if (!active) return;
        setErrors(prev=>[...prev.filter(entry=>entry.key!==key),
          {key,message:readError(err,key==='community'?'Student reviews':'Earlier published reviews')}]);
        done(key);
      }
    };
    observe(REVIEW_COLLECTION,setCommunity,'community');
    observe(LEGACY_COLLECTION,setLegacy,'legacy');
    // Live total for the feed badge. The feed loads only a capped window
    // (200 newest), so reviews.length can never be the true total — the
    // badge must come from these counts. Any failure keeps totalCount null
    // and the badge falls back to the loaded length (never a wrong number).
    (async () => {
      try {
        const [c, l] = await Promise.all([countCommunityReviews({ activeOnly: true }), countLegacyReviews()]);
        if (active && Number.isFinite(c) && Number.isFinite(l)) setTotalCount(c + l);
      } catch (_) { /* badge fallback: loaded length */ }
    })();
    return () => {active=false;};
  }, [reloadKey]);
  const reviews = useMemo(() => [...community,...legacy].filter(r =>
    // A typed course code is a PREFIX match: "MTH" shows MTH101/MTH202/
    // MTH601, "CS" shows every CS subject, while a full code ("CS101")
    // still matches only that subject. An empty code matches nothing.
    (allSubjects || (browseSubject && courseCode(r.subject).startsWith(browseSubject))) &&
    (browseTerm==='all' || String(r.term||'').toLowerCase()===browseTerm) &&
    [r.subject,r.summary,r.topics,r.sharedBy,r.semester,r.examDate]
      .some(value => String(value||'').toLowerCase().includes(reviewSearch.trim().toLowerCase()))
  ).sort((a,b)=>sortBy==='oldest'
    ? dateValue(a.createdAt)-dateValue(b.createdAt)
    : dateValue(b.createdAt)-dateValue(a.createdAt)),
  [community,legacy,allSubjects,browseSubject,browseTerm,reviewSearch,sortBy]);
  // Short-code links (/r/<code>) resolve to the full review id once the
  // feed loads; the existing highlight + not-found logic then runs
  // unchanged. Resolved against the unfiltered feed so a linked review is
  // found even if a browse filter is active.
  const allReviews = useMemo(() => [...community, ...legacy], [community, legacy]);
  // Restore a share queue after the tab was reloaded while the user was in
  // WhatsApp (mobile return-to-page). The stored ids ARE the snapshot, so
  // the queue comes back exactly as it was, at the same position,
  // regardless of the current filters. Reviews deleted meanwhile are
  // skipped; an empty resolution clears the stored queue.
  useEffect(() => {
    if (!restoredShare || shareList) return;
    if (loading || !allReviews.length) return;
    const byId = new Map(allReviews.map(r => [String(r.id), r]));
    const resolved = restoredShare.ids.map(id => byId.get(String(id))).filter(Boolean);
    if (!resolved.length) { clearShareQueue(); setRestoredShare(null); return; }
    setShareList(resolved);
    setShareIndex(Math.min(restoredShare.index, resolved.length - 1));
    setShareDone(false);
    setRestoredShare(null);
  }, [restoredShare, shareList, loading, allReviews]);
  const resolvedHighlightId = highlightReviewId || (highlightShortCode && !loading
    ? (allReviews.find((r) => shortReviewCode(r.id) === highlightShortCode)?.id || '__shortcode_not_found__')
    : '');
  const highlighted = resolvedHighlightId ? reviews.find((r) => String(r.id) === String(resolvedHighlightId)) : null;
  const submitTerm = browseTerm === 'all' ? (term === 'finalterm' ? 'finalterm' : 'midterm') : browseTerm;
  const onSuccessfullyPublished = (code, examTerm) => {
    setBrowseSubject('');
    setAllSubjects(true);
    setBrowseTerm('all');
    // Refresh the list to show the newly published review immediately.
    setReloadKey(n => n + 1);
    onPublished?.(code,examTerm);
  };
  // Bulk WhatsApp sharing: a web page cannot send many WhatsApp messages in
  // one click — api.whatsapp.com opens one prefilled chat at a time and the
  // user taps Send for each. So "Share all" walks the currently shown
  // reviews one by one, opening each review's EXACT per-review share link
  // (whatsAppReviewUrl — the same text as the card's Share on WhatsApp
  // button), with a small panel tracking progress. The queue is a snapshot
  // of the filtered list at the moment sharing starts, so changing the
  // filters mid-queue cannot skip or repeat a review.
  // The queue panel is NEVER gated on whether WhatsApp opened: on real
  // phones window.open() returns null even when the WhatsApp tab DID open,
  // and the old null-check wrongly showed a "popup blocked" error instead
  // of the panel, leaving the user stuck on review 1. Opening now goes
  // through real anchor taps — a user gesture, never blocked as a popup.
  // ONE TAP PER REVIEW: "Share all" opens review 1; the panel's "Next
  // review" control IS the WhatsApp link for the next review, so one tap
  // both advances the queue and opens that review. There is no separate
  // advance step and open step. The queue position is written to
  // sessionStorage synchronously inside these handlers (not in an effect),
  // so it survives even if the tab is evicted mid-navigation.
  // The Next link's href is only the address shown for right-click /
  // copy-link: the click itself is preventDefaulted and opened through
  // openShareLink with the URL captured BEFORE the state update, because
  // React flushes the update before the browser follows the href and a
  // plain anchor would navigate to the re-rendered, one-ahead href
  // (the off-by-one that skipped the displayed review).
  const openShareLink = (review) => {
    try {
      const a = document.createElement('a');
      a.href = whatsAppReviewUrl(review);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (_) {
      // No-op: the panel's own retry link for the current review is the fallback.
    }
  };
  const startShareAll = () => {
    if (!reviews.length || shareList) return;
    setShareList(reviews); setShareIndex(0); setShareDone(false); setRestoredShare(null);
    saveShareQueue(reviews.map(r => r.id), 0);
    openShareLink(reviews[0]);
  };
  const nextShare = (e) => {
    if (!shareList) return;
    if (shareIndex + 1 >= shareList.length) { setShareDone(true); clearShareQueue(); return; }
    const next = shareIndex + 1;
    // OFF-BY-ONE FIX: the Next anchor's href is derived from shareIndex,
    // and React flushes this click's setShareIndex synchronously — before
    // the browser follows the href. A plain anchor click therefore
    // navigated to the RE-RENDERED (one-ahead) href, opening the review
    // after the one the panel just displayed and skipping it entirely.
    // So capture the next review's link FIRST and open it programmatically
    // (the same openShareLink startShareAll uses for review 1), and stop
    // the anchor's own navigation.
    if (e) e.preventDefault();
    openShareLink(shareList[next]);
    setShareIndex(next);
    saveShareQueue(shareList.map(r => r.id), next);
  };
  const finishShareAll = () => { setShareDone(true); clearShareQueue(); };
  const stopShareAll = () => { setShareList(null); setShareIndex(0); setShareDone(false); setRestoredShare(null); clearShareQueue(); };
  return <div className="edx-paper">
    <section className="edx-paper-hero" aria-labelledby="edx-paper-title">
      <span className="edx-paper-kicker"><MessageCircle size={16}/> Paper reviews</span>
      <h1 id="edx-paper-title">Learn from students who have taken the exam.</h1>
      <p>Read recent paper experiences, share yours and pick up useful preparation tips.</p>
      <div className="edx-paper-hero-actions"><a href="#edx-paper-feed">Browse reviews <ExternalLink size={15}/></a><a href="#edx-paper-share-title" onClick={()=>setShowForm(true)}>Write a review <Send size={15}/></a></div>
    </section>
    <div className="edx-paper-browser" role="group" aria-label="Find paper reviews">
      <label>Course code<input value={browseSubject} list="edx-paper-subjects" maxLength={12} placeholder="e.g. CS620" onChange={e=>{setBrowseSubject(courseCode(e.target.value));setAllSubjects(false);}}/><datalist id="edx-paper-subjects">{[...new Set([...SUBJECTS,subject,...community.map(r=>courseCode(r.subject)),...legacy.map(r=>courseCode(r.subject))])].filter(Boolean).map(code=><option key={code} value={code}/>)}</datalist></label>
      <label>Exam type<select value={browseTerm} onChange={e=>setBrowseTerm(e.target.value)}><option value="all">All exam types</option><option value="midterm">Midterm</option><option value="finalterm">Finalterm</option></select></label>
      <label className="edx-paper-all-subjects"><input type="checkbox" checked={allSubjects} onChange={e=>{setAllSubjects(e.target.checked);if(e.target.checked)setBrowseSubject('');}}/> Show reviews for all subjects</label>
    </div>
    {showForm && <ReviewSubmission user={user} subject={browseSubject} term={submitTerm} onPublished={onSuccessfullyPublished} />}
    <div className="edx-paper-join"><div className="edx-paper-join-head"><MessageCircle size={19}/><strong>Join us WhatsApp</strong></div><p>Follow EduNexus for more paper discussions and updates.</p><div className="edx-paper-join-actions"><a href={EDUNEXUS_WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer">Join Channel <ExternalLink size={15}/></a><a href={EDUNEXUS_WHATSAPP_GROUP_INVITE} target="_blank" rel="noopener noreferrer">Join Group <ExternalLink size={15}/></a></div></div>
    <section className="edx-paper-feed" id="edx-paper-feed" aria-labelledby="edx-paper-feed-title">
      <div className="edx-paper-feed-head"><div><span className="edx-paper-kicker"><MessageCircle size={16} /> Shared by students</span><h2 id="edx-paper-feed-title">{allSubjects ? 'Latest paper experiences' : 'Paper experiences for '+browseSubject}</h2><p>Browse shared completed-exam experiences or search for a specific subject.</p></div><div className="edx-paper-feed-side"><span className="edx-paper-feed-count">{loading ? '…' : (allSubjects && browseTerm==='all' && !reviewSearch.trim() && totalCount!=null ? totalCount : reviews.length)} {(loading ? 'reviews' : (allSubjects && browseTerm==='all' && !reviewSearch.trim() && totalCount!=null ? totalCount : reviews.length)===1?'review':'reviews')}</span>{!loading && !shareList && reviews.length > 0 && <button type="button" className="edx-paper-share-all" onClick={startShareAll}><Share2 size={16} /> Share all {reviews.length} on WhatsApp</button>}</div></div>
      {!showForm && <button type="button" className="edx-paper-write-cta" onClick={()=>setShowForm(true)}><Send size={17}/> Write a review</button>}
      <div className="edx-paper-feed-controls">
        <label><Search size={17}/><input type="search" value={reviewSearch} onChange={e=>setReviewSearch(e.target.value)} placeholder="Find a subject, topic or keyword…" aria-label="Search paper reviews"/></label>
        <select value={sortBy} onChange={e=>setSortBy(e.target.value)} aria-label="Sort paper reviews"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
      </div>
      {shareList && <section className="edx-paper-share-queue" aria-label="Share all reviews on WhatsApp">
        {shareDone ? <>
          <strong>Done — all {shareList.length} {shareList.length === 1 ? 'review' : 'reviews'} opened on WhatsApp.</strong>
          <p>Each review opened as its own WhatsApp message, in the same format as the Share on WhatsApp button on a single review.</p>
          <div className="edx-paper-share-queue-actions"><button type="button" className="edx-paper-copy" onClick={stopShareAll}>Close</button></div>
        </> : <>
          <strong>Review {shareIndex + 1} of {shareList.length} — {safe(shareList[shareIndex].subject, 12)} · {formatExamDate(shareList[shareIndex].examDate)}</strong>
          <p>Har review ke liye Next dabayein — agla review WhatsApp mein khul jaye ga.</p>
          <div className="edx-paper-share-queue-actions">
            <button type="button" className="edx-paper-copy" onClick={stopShareAll}>Stop</button>
            {shareIndex + 1 >= shareList.length
              ? <button type="button" className="edx-paper-whatsapp" onClick={finishShareAll}>Done</button>
              : <a href={whatsAppReviewUrl(shareList[shareIndex + 1])} target="_blank" rel="noopener noreferrer" className="edx-paper-whatsapp" onClick={nextShare}><Share2 size={16} /> Next review</a>}
          </div>
          <p><a href={whatsAppReviewUrl(shareList[shareIndex])} target="_blank" rel="noopener noreferrer">WhatsApp na khula ho to is review ko dobara kholein</a></p>
        </>}
      </section>}
      {loading && <PaperReviewsSkeleton/>}
      {errors.map(error => <div key={error.key} className="edx-paper-alert" role="alert">{error.message} <button type="button" onClick={()=>setReloadKey(n=>n+1)}>Retry</button></div>)}
      {!loading && !reviews.length && !errors.length && <div className="edx-paper-empty"><MessageCircle size={28}/><h3>{allSubjects?'No published paper reviews yet':'No reviews match these filters'}</h3><p>{allSubjects?'If you shared a review earlier, it appears here once it is published.':'Try All subjects, All exam types, or another keyword.'}</p><NotFoundHelp /></div>}
      {resolvedHighlightId && !loading && !highlighted && <div className="edx-paper-alert" role="alert">This shared review could not be found — it may have been removed. Showing all reviews below. <NotFoundHelp compact /></div>}
      <div className="edx-paper-review-list">{reviews.map(review=><ReviewCard key={review.collectionName+':'+review.id} review={review} user={user} highlight={resolvedHighlightId ? String(review.id) === String(resolvedHighlightId) : false}/>)}</div>
      <section className="edx-paper-seo" aria-label="About VU paper reviews"><h2>Real VU Paper Reviews Shared by Students</h2><div className="edx-paper-seo-text"><p>EduNexus Paper Reviews is where Virtual University students share real midterm and final term experiences — which topics appeared, how difficult the paper was, and what to revise. Browse by subject code, exam type or semester, then copy or share any review on WhatsApp — or write your own in under two minutes to help fellow VU students prepare.</p></div></section>
      <p className="edx-paper-disclaimer">Only share material you are allowed to discuss. Reviews containing spam or private exam material may be removed.</p>
    </section>
  </div>;
}
