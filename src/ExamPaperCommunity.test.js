import React from 'react';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { readFileSync } from 'fs';
import path from 'path';
import ExamPaperCommunity, { stripReviewLeadIns } from './ExamPaperCommunity';
import PaperReviewsSkeleton from './ExamPaperSkeleton';
import { examReviewText, whatsAppReviewUrl } from './examReviewFormat';
import { collection, onSnapshot, query } from 'firebase/firestore';
import {
  listCommunityReviews, listLegacyReviews, listSubmissions,
  subscribeCommunityReviews, subscribeLegacyReviews, subscribeSubmissions,
} from './db/examReviews';

jest.mock('./firebase-client', () => ({ db:{}, storage:{} }));
// The component reads through the db adapter (Firebase branch by default in
// tests). Mock the adapter's list/subscribe functions with the same fixtures
// the old Firestore onSnapshot mock used to provide.
jest.mock('./db/examReviews', () => {
  return {
    submitCommunityReview: jest.fn(),
    submitFeedbackReport: jest.fn(),
    listCommunityReviews: jest.fn(),
    listLegacyReviews: jest.fn(),
    listSubmissions: jest.fn(),
    subscribeCommunityReviews: jest.fn(),
    subscribeLegacyReviews: jest.fn(),
    subscribeSubmissions: jest.fn(),
  };
});
jest.mock('firebase/storage', () => ({
  deleteObject:jest.fn(), getDownloadURL:jest.fn(), ref:jest.fn(), uploadBytes:jest.fn()
}));
jest.mock('firebase/firestore', () => ({
  collection:jest.fn((db,...segments)=>({name:segments[segments.length-1]})),
  doc:jest.fn((ref,id)=>({name:ref.name,id})),
  getDoc:jest.fn(()=>Promise.resolve({exists:()=>false})),
  limit:jest.fn(n=>({limit:n})),
  where:jest.fn((field,operator,value)=>({field,operator,value})),
  query:jest.fn((reference,...constraints)=>({...reference,constraints})),
  onSnapshot:jest.fn(),
  addDoc:jest.fn(),setDoc:jest.fn(),serverTimestamp:jest.fn(),Timestamp:{fromDate:jest.fn(v=>v)}
}));

const posted = (id, subject, term, summary) => ({
  id, subject,term,summary,sharedBy:'Student',examDate:'2026-09-22',
  difficulty:'moderate',createdAt:{toMillis:()=>Date.parse('2026-09-22')}
});
beforeEach(() => {
  // A share queue persists in sessionStorage across remounts by design —
  // clear it so tests never inherit a queue from an earlier test.
  window.sessionStorage.clear();
  // CRA's Jest configuration resets mock implementations between tests.
  collection.mockImplementation((_db,...segments)=>({name:segments[segments.length-1]}));
  query.mockImplementation((reference,...constraints)=>({...reference,constraints}));
  onSnapshot.mockImplementation((source,notify) => {
    const records = source.name === 'examCommunityReviews'
      ? [posted('first','MGT611','finalterm','Previously shared MGT611 final exam review')]
      : source.name === 'examReviews'
        ? [posted('older','CS620','midterm','Previously published CS620 paper review')]
        : source.name === 'examReviewSubmissions'
          ? [{id:'pending',userId:'reader123',subject:'MGT611',term:'midterm',
            examDate:'2026-09-21',summary:'An older privately submitted paper review',status:'pending'}]
          : [];
    notify({docs:records.map(item=>({id:item.id,data:()=>item}))});
    return jest.fn();
  });
  // Adapter mocks (wiped by jest.clearAllMocks in afterEach, so re-arm here).
  listCommunityReviews.mockResolvedValue(
    [posted('first','MGT611','finalterm','Previously shared MGT611 final exam review')]);
  listLegacyReviews.mockResolvedValue(
    [posted('older','CS620','midterm','Previously published CS620 paper review')]);
  listSubmissions.mockResolvedValue(
    [{id:'pending',userId:'reader123',subject:'MGT611',term:'midterm',
      examDate:'2026-09-21',summary:'An older privately submitted paper review',status:'pending'}]);
  subscribeCommunityReviews.mockImplementation(() => jest.fn());
  subscribeLegacyReviews.mockImplementation(() => jest.fn());
  subscribeSubmissions.mockImplementation(() => jest.fn());
});
afterEach(()=>{cleanup();jest.clearAllMocks();});

test('old public reviews remain visible irrespective of MCQ subject/term selection', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  expect(screen.getByText('Previously published CS620 paper review')).toBeInTheDocument();
  const controls = screen.getByRole('group',{name:'Find paper reviews'});
  // Filter by the course code typed in the field (the subject prop does not
  // drive the feed filter): MGT611 stays, CS620 goes.
  fireEvent.change(within(controls).getByLabelText('Course code'),{target:{value:'MGT611'}});
  expect(screen.getByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  expect(screen.queryByText('Previously published CS620 paper review')).not.toBeInTheDocument();
  fireEvent.change(within(controls).getByLabelText('Exam type'),{target:{value:'midterm'}});
  expect(screen.queryByText('Previously shared MGT611 final exam review')).not.toBeInTheDocument();
  fireEvent.click(within(controls).getByLabelText('Show reviews for all subjects'));
  expect(screen.getByText('Previously published CS620 paper review')).toBeInTheDocument();
});

test('a course-code prefix matches every subject in that category', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
    posted('mth601','MTH601','finalterm','MTH601 finalterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([
    posted('cs101','CS101','midterm','CS101 midterm review'),
    posted('cs201','CS201','midterm','CS201 midterm review'),
  ]);
  render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
  expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
  const controls = screen.getByRole('group',{name:'Find paper reviews'});
  const codeInput = within(controls).getByLabelText('Course code');
  // Prefix: "MTH" shows every MTH subject, no CS subject.
  fireEvent.change(codeInput,{target:{value:'MTH'}});
  expect(screen.getByText('MTH101 midterm review')).toBeInTheDocument();
  expect(screen.getByText('MTH202 midterm review')).toBeInTheDocument();
  expect(screen.getByText('MTH601 finalterm review')).toBeInTheDocument();
  expect(screen.queryByText('CS101 midterm review')).not.toBeInTheDocument();
  expect(screen.queryByText('CS201 midterm review')).not.toBeInTheDocument();
  // Lowercase input is normalized: "mth" matches the same MTH reviews.
  fireEvent.change(codeInput,{target:{value:'mth'}});
  expect(screen.getByText('MTH101 midterm review')).toBeInTheDocument();
  expect(screen.queryByText('CS101 midterm review')).not.toBeInTheDocument();
  // A full code still matches only that subject.
  fireEvent.change(codeInput,{target:{value:'CS101'}});
  expect(screen.getByText('CS101 midterm review')).toBeInTheDocument();
  expect(screen.queryByText('CS201 midterm review')).not.toBeInTheDocument();
  expect(screen.queryByText('MTH101 midterm review')).not.toBeInTheDocument();
  // An empty code matches nothing (use the checkbox to see everything again).
  fireEvent.change(codeInput,{target:{value:''}});
  expect(screen.queryByText('CS101 midterm review')).not.toBeInTheDocument();
  expect(screen.queryByText('MTH101 midterm review')).not.toBeInTheDocument();
});

test('share all on WhatsApp walks the shown reviews one at a time', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
    posted('mth601','MTH601','finalterm','MTH601 finalterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([
    posted('cs101','CS101','midterm','CS101 midterm review'),
  ]);
  // Opening goes through a real anchor click, never window.open: capture the
  // href of every anchor the component clicks, without letting jsdom
  // navigate anywhere.
  const openedHrefs = [];
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { openedHrefs.push(this.getAttribute('href')); });
  const storedQueue = () => JSON.parse(window.sessionStorage.getItem('edx-paper-share-queue-v1'));
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 4 on WhatsApp' }));
    // The first review opens with the exact per-review share link, and the
    // queue position is persisted for the return from WhatsApp.
    expect(openedHrefs).toHaveLength(1);
    expect(openedHrefs[0]).toBe(whatsAppReviewUrl(posted('mth101','MTH101','midterm','MTH101 midterm review')));
    expect(screen.getByText(/Review 1 of 4/)).toBeInTheDocument();
    expect(storedQueue()).toEqual({ ids: ['mth101', 'mth202', 'mth601', 'cs101'], index: 0 });
    // ONE TAP PER REVIEW: the "Next review" control IS the WhatsApp link
    // for the next review — one tap both advances and opens it.
    const nextLink = () => screen.getByRole('link', { name: 'Next review' });
    expect(nextLink()).toHaveAttribute('href', whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    // The small retry link re-opens the CURRENT review only.
    expect(screen.getByRole('link', { name: 'WhatsApp na khula ho to is review ko dobara kholein' })).toHaveAttribute('href', whatsAppReviewUrl(posted('mth101','MTH101','midterm','MTH101 midterm review')));
    fireEvent.click(nextLink());
    // The click opens the next review PROGRAMMATICALLY with the URL
    // captured before the state update (a plain anchor click would
    // navigate to the re-rendered, one-ahead href — the off-by-one that
    // skipped the displayed review). The opened review must be exactly
    // the one the panel now displays.
    expect(openedHrefs).toHaveLength(2);
    expect(openedHrefs[1]).toBe(whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    expect(screen.getByText(/Review 2 of 4 — MTH202/)).toBeInTheDocument();
    expect(storedQueue()).toEqual({ ids: ['mth101', 'mth202', 'mth601', 'cs101'], index: 1 });
    expect(nextLink()).toHaveAttribute('href', whatsAppReviewUrl(posted('mth601','MTH601','finalterm','MTH601 finalterm review')));
    expect(screen.getByRole('link', { name: 'WhatsApp na khula ho to is review ko dobara kholein' })).toHaveAttribute('href', whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    fireEvent.click(nextLink());
    expect(openedHrefs).toHaveLength(3);
    expect(openedHrefs[2]).toBe(whatsAppReviewUrl(posted('mth601','MTH601','finalterm','MTH601 finalterm review')));
    expect(screen.getByText(/Review 3 of 4 — MTH601/)).toBeInTheDocument();
    fireEvent.click(nextLink());
    expect(openedHrefs).toHaveLength(4);
    expect(openedHrefs[3]).toBe(whatsAppReviewUrl(posted('cs101','CS101','midterm','CS101 midterm review')));
    expect(screen.getByText(/Review 4 of 4 — CS101/)).toBeInTheDocument();
    // On the last review there is no next review: the control becomes Done.
    expect(screen.queryByRole('link', { name: 'Next review' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText(/Done — all 4 reviews opened on WhatsApp/)).toBeInTheDocument();
    expect(openedHrefs).toHaveLength(4);
    expect(window.sessionStorage.getItem('edx-paper-share-queue-v1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(/Done — all 4 reviews/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Share all 4 on WhatsApp' })).toBeInTheDocument();
  } finally {
    clickSpy.mockRestore();
  }
});

test('in the share-all panel Stop sits left of Next review', async () => {
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
  try {
    render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
    expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' }));
    const actions = document.querySelector('.edx-paper-share-queue-actions');
    expect(actions).not.toBeNull();
    const controls = [...actions.children];
    expect(controls).toHaveLength(2);
    expect(controls[0].textContent).toMatch(/Stop/);
    expect(controls[1].textContent).toMatch(/Next review/);
  } finally {
    clickSpy.mockRestore();
  }
});

test('share queue survives a page reload while the user is in WhatsApp', async () => {
  // Mobile return-to-page: the tab is reloaded while the user sends a
  // review in WhatsApp, wiping React state. The panel must come back at
  // the same position from the persisted queue.
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([]);
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' }));
    expect(screen.getByText(/Review 1 of 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Next review' }));
    expect(screen.getByText(/Review 2 of 2/)).toBeInTheDocument();
    expect(JSON.parse(window.sessionStorage.getItem('edx-paper-share-queue-v1'))).toEqual({ ids: ['mth101', 'mth202'], index: 1 });
    // Simulate the reload: unmount and mount a fresh component instance.
    cleanup();
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText(/Review 2 of 2/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next review' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByText(/Review 2 of 2/)).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem('edx-paper-share-queue-v1')).toBeNull();
  } finally {
    clickSpy.mockRestore();
  }
});

test('next review opens exactly the review the panel then displays, even after a reload', async () => {
  // Regression (live, 2026-12-07): the Next anchor's href was derived from
  // shareIndex, and React flushes the click's state update before the
  // browser follows the href — so the browser opened the re-rendered,
  // one-ahead review while the panel displayed the previous one, and the
  // displayed review was skipped and never shared. At every step the
  // review WhatsApp actually opens must be the review the panel shows.
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
    posted('mth601','MTH601','finalterm','MTH601 finalterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([]);
  const openedHrefs = [];
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { openedHrefs.push(this.getAttribute('href')); });
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 3 on WhatsApp' }));
    expect(openedHrefs).toEqual([whatsAppReviewUrl(posted('mth101','MTH101','midterm','MTH101 midterm review'))]);
    expect(screen.getByText(/Review 1 of 3 — MTH101/)).toBeInTheDocument();
    // Step 2: the Next link's href and the opened review must both be the
    // review the panel is about to display.
    expect(screen.getByRole('link', { name: 'Next review' })).toHaveAttribute('href', whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    fireEvent.click(screen.getByRole('link', { name: 'Next review' }));
    expect(openedHrefs).toHaveLength(2);
    expect(openedHrefs[1]).toBe(whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    expect(screen.getByText(/Review 2 of 3 — MTH202/)).toBeInTheDocument();
    // Reload mid-queue: the panel restores at the same position, and the
    // next tap must still open exactly the review the panel then shows.
    cleanup();
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText(/Review 2 of 3 — MTH202/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next review' })).toHaveAttribute('href', whatsAppReviewUrl(posted('mth601','MTH601','finalterm','MTH601 finalterm review')));
    fireEvent.click(screen.getByRole('link', { name: 'Next review' }));
    expect(openedHrefs).toHaveLength(3);
    expect(openedHrefs[2]).toBe(whatsAppReviewUrl(posted('mth601','MTH601','finalterm','MTH601 finalterm review')));
    expect(screen.getByText(/Review 3 of 3 — MTH601/)).toBeInTheDocument();
  } finally {
    clickSpy.mockRestore();
  }
});

test('share-all panel renders even when the browser would report a blocked popup', async () => {
  // Regression: on real phones window.open() returns null even when the
  // WhatsApp tab DID open, and the old null-check showed a "popup blocked"
  // error instead of the queue panel. The panel must never depend on any
  // popup detection: window.open is never called at all.
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([]);
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' }));
    expect(openSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Review 1 of 2/)).toBeInTheDocument();
    // The old false error is gone (the small retry link below the panel is
    // fine — it never replaces the panel and never claims the browser
    // blocked anything).
    expect(screen.queryByText(/your browser blocked the popup/)).not.toBeInTheDocument();
    expect(screen.queryByText(/blocked the popup/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next review' })).toHaveAttribute('href', whatsAppReviewUrl(posted('mth202','MTH202','midterm','MTH202 midterm review')));
    expect(JSON.parse(window.sessionStorage.getItem('edx-paper-share-queue-v1'))).toEqual({ ids: ['mth101', 'mth202'], index: 0 });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('link', { name: 'Next review' }));
    expect(screen.getByText(/Review 2 of 2/)).toBeInTheDocument();
    expect(JSON.parse(window.sessionStorage.getItem('edx-paper-share-queue-v1'))).toEqual({ ids: ['mth101', 'mth202'], index: 1 });
    // Next also opens programmatically now (URL captured before the state
    // update), so a second anchor click happened — one per review shared.
    expect(clickSpy).toHaveBeenCalledTimes(2);
  } finally {
    openSpy.mockRestore();
    clickSpy.mockRestore();
  }
});

test('every WhatsApp share ends with the EduNexus channel and group links, while the review text itself stays unchanged', () => {
  const review = posted('mth101', 'MTH101', 'midterm', 'MTH101 midterm review');
  const message = new URL(whatsAppReviewUrl(review)).searchParams.get('text');
  // Both links are attached to every shared message, after the existing
  // share text — which stays byte-identical.
  expect(message.startsWith(examReviewText(review))).toBe(true);
  expect(message.endsWith('\n\nJoin our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45\nJoin our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2')).toBe(true);
  // The stored/card review text itself is verbatim — no channel/group link in it.
  expect(examReviewText(review)).not.toContain('whatsapp.com/channel');
  expect(examReviewText(review)).not.toContain('chat.whatsapp.com');
  expect(examReviewText(review).endsWith('https://edunexus-app.vercel.app/paper-reviews')).toBe(true);
});

test('per-review Share and share-all Next both carry the channel and group links', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([]);
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    // Per-review Share on WhatsApp carries both links.
    const shareLinks = screen.getAllByRole('link', { name: 'Share on WhatsApp' });
    expect(shareLinks.length).toBeGreaterThan(0);
    shareLinks.forEach((link) => {
      const text = new URL(link.getAttribute('href')).searchParams.get('text');
      expect(text).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
      expect(text).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
    });
    // Share-all: the Next link for the second review carries both links too.
    fireEvent.click(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' }));
    expect(screen.getByText(/Review 1 of 2/)).toBeInTheDocument();
    const nextText = new URL(screen.getByRole('link', { name: 'Next review' }).getAttribute('href')).searchParams.get('text');
    expect(nextText).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
    expect(nextText).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
  } finally {
    clickSpy.mockRestore();
  }
});

test('share-all button shows the filtered count and hides when nothing matches', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
    posted('mth601','MTH601','finalterm','MTH601 finalterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([
    posted('cs101','CS101','midterm','CS101 midterm review'),
  ]);
  render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
  expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Share all 4 on WhatsApp' })).toBeInTheDocument();
  const controls = screen.getByRole('group',{name:'Find paper reviews'});
  fireEvent.change(within(controls).getByLabelText('Course code'),{target:{value:'MTH'}});
  expect(screen.getByRole('button', { name: 'Share all 3 on WhatsApp' })).toBeInTheDocument();
  fireEvent.change(within(controls).getByLabelText('Course code'),{target:{value:'BIO'}});
  expect(screen.queryByRole('button', { name: /Share all \d+ on WhatsApp/ })).not.toBeInTheDocument();
});

test('stopping a share queue closes the panel without opening more reviews', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('mth101','MTH101','midterm','MTH101 midterm review'),
    posted('mth202','MTH202','midterm','MTH202 midterm review'),
  ]);
  listLegacyReviews.mockResolvedValue([]);
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {});
  try {
    render(<ExamPaperCommunity user={null} subject="MTH101" term="midterm"/>);
    expect(await screen.findByText('MTH101 midterm review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('edx-paper-share-queue-v1')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByText(/Review 1 of 2/)).not.toBeInTheDocument();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('edx-paper-share-queue-v1')).toBeNull();
    expect(screen.getByRole('button', { name: 'Share all 2 on WhatsApp' })).toBeInTheDocument();
  } finally {
    clickSpy.mockRestore();
  }
});

test('review cards show the review itself, with no repeated heading or redundant byline', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  // The same "Paper content & preparation advice" heading used to repeat on
  // every card, and a "Shared by a student" byline repeated the reviewer
  // already shown in the card meta — both are gone; the review text stays.
  expect(screen.queryByText(/Paper content & preparation advice/)).not.toBeInTheDocument();
  expect(screen.queryByText('Shared by a student')).not.toBeInTheDocument();
  expect(screen.getByText('Previously published CS620 paper review')).toBeInTheDocument();
});

test('checking "Show reviews for all subjects" clears the typed course code', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  const controls = screen.getByRole('group', { name: 'Find paper reviews' });
  const codeInput = within(controls).getByLabelText('Course code');
  fireEvent.change(codeInput, { target: { value: 'MGT611' } });
  expect(screen.queryByText('Previously published CS620 paper review')).not.toBeInTheDocument();
  // Ticking "all subjects" must not leave a code in the field that the
  // filter then ignores — the field is cleared with it.
  fireEvent.click(within(controls).getByLabelText('Show reviews for all subjects'));
  expect(codeInput.value).toBe('');
  expect(screen.getByText('Previously published CS620 paper review')).toBeInTheDocument();
});

test('the about section is one short paragraph, not a wall of text', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  const seo = screen.getByLabelText('About VU paper reviews');
  expect(within(seo).getByRole('heading', { name: 'Real VU Paper Reviews Shared by Students' })).toBeInTheDocument();
  expect(within(seo).getAllByRole('paragraph')).toHaveLength(1);
  expect(within(seo).getByText(/write your own in under two minutes/)).toBeInTheDocument();
  expect(screen.queryByText(/Unlike generic past papers/)).not.toBeInTheDocument();
  expect(screen.queryByText(/This first-hand information is incredibly valuable/)).not.toBeInTheDocument();
});

test('loading shows placeholder review cards while reviews load', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  // Checked synchronously, before the mocked lists resolve.
  expect(screen.getByText('Loading student reviews…')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-skeleton-card')).toHaveLength(3);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-skeleton-card')).toHaveLength(0);
});

test('the Join us WhatsApp block sits between the filters and the review list, with channel and group links', async () => {
  render(<ExamPaperCommunity user={null} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  const browser = document.querySelector('.edx-paper-browser');
  const list = document.querySelector('.edx-paper-review-list');
  const group = document.querySelector('.edx-paper-join');
  expect(browser).not.toBeNull();
  expect(list).not.toBeNull();
  expect(group).not.toBeNull();
  // The join block lives where the earlier-submissions box was: after the
  // filters, before the feed list — never below the list.
  expect(browser.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(group.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText('Join us WhatsApp')).toBeInTheDocument();
  const channel = screen.getByRole('link', { name: /Join Channel/ });
  const groupLink = screen.getByRole('link', { name: /Join Group/ });
  expect(channel).toHaveAttribute('href', 'https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
  expect(groupLink).toHaveAttribute('href', 'https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
});

test('the shared loading skeleton renders three placeholder cards', () => {
  render(<PaperReviewsSkeleton />);
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.getByText('Loading student reviews…')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-skeleton-card')).toHaveLength(3);
  // The cards must be present in the accessibility tree too (no
  // aria-hidden): a page-content read that only sees the loading text
  // means the placeholders are invisible to the reader.
  expect(document.querySelectorAll('.edx-paper-skeleton-card[aria-hidden]')).toHaveLength(0);
});

test('the loading skeleton is styled from the first paint, with visible placeholder bars', () => {
  // jsdom has no layout engine, so this is asserted from the stylesheets
  // that ship. The skeleton lives in the global stylesheet (loaded with
  // the first paint) as well as the lazy chunks — on a hard refresh the
  // lazy CSS can still be loading when the skeleton first renders, and
  // the old near-invisible #f5f7ff bars on white read as plain text only.
  const globalCss = readFileSync(path.join(process.cwd(),'src/index.css'),'utf8');
  expect(globalCss).toContain('.edx-paper-skeleton-card');
  expect(globalCss).toContain('background:#dfe6f3');
  const communityCss = readFileSync(path.join(process.cwd(),'src/exam-paper-community.css'),'utf8');
  expect(communityCss).toContain('.edx-paper-skeleton-line{display:block;height:12px;border-radius:6px;background:#dfe6f3}');
  expect(communityCss).not.toContain('.edx-paper-skeleton-line{display:block;height:12px;border-radius:6px;background:var(--ep-soft)}');
  const hubCss = readFileSync(path.join(process.cwd(),'src/exam-prep-hub.css'),'utf8');
  expect(hubCss).toContain('.edx-paper-skeleton-line{display:block;height:12px;border-radius:6px;background:#dfe6f3}');
});

test('old lead-in lines are stripped from the displayed card text only', async () => {
  listCommunityReviews.mockResolvedValue([
    posted('lead', 'ENG201', 'midterm', 'Paper Content:\nTopics:CS401\nThe paper was easy and conceptual.'),
    posted('mid', 'CS408', 'midterm', 'Short questions were easy.\nTopics:CS501 was covered in lectures.'),
    {...posted('edu', 'EDU405', 'midterm', '📖 *Course Code* EDU405\n*Paper Content:*\nThe paper was easy.'), topics: 'EDU405 revision notes'},
  ]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="ENG201" term="midterm"/>);
  expect(await screen.findByText('The paper was easy and conceptual.')).toBeInTheDocument();
  const cardText = [...document.querySelectorAll('.edx-paper-card')].map(c => c.textContent).join('\n');
  expect(cardText).not.toContain('Paper Content:');
  expect(cardText).not.toContain('Topics:CS401');
  // A Topics line in the middle of the text is real content, not a lead-in.
  expect(cardText).toContain('Topics:CS501 was covered in lectures.');
  // The share/copy text still carries the full stored text, lead-ins included.
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  expect(share).toHaveAttribute('href', expect.stringContaining('Paper%20Content'));
  // The Topics:CODE line used to render from the review's topics field as
  // its own line on every card (main feed and "Previous paper" cards share
  // this component) — it is gone from the display, as are the forwarded
  // header lines. The topics field itself still feeds search: a word that
  // only appears in topics still finds the review.
  expect(cardText).not.toContain('Topics:EDU405');
  expect(cardText).not.toContain('Course Code');
  expect(cardText).toContain('The paper was easy.');
  fireEvent.change(screen.getByLabelText('Search paper reviews'), { target: { value: 'revision' } });
  expect(screen.getByText('The paper was easy.')).toBeInTheDocument();
});

test('stripReviewLeadIns strips only leading Paper Content / Topics lines', () => {
  expect(stripReviewLeadIns('Paper Content:\nTopics:CS401\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('Paper Content\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('Topics: CS501\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('First line.\nTopics:CS401 stays here')).toBe('First line.\nTopics:CS401 stays here');
  expect(stripReviewLeadIns('Paper Content:')).toBe('Paper Content:');
  // Forwarded header forms seen on live cards: an emoji course-code line
  // followed by an asterisked Paper Content line, and asterisked Topics.
  expect(stripReviewLeadIns('📖 *Course Code* EDU405\n*Paper Content:*\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('Course Code: CS101\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('*Paper Content:*\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('*Topics:CS401*\nReal text')).toBe('Real text');
  // ...but genuine first lines that merely mention topics or a course code
  // are content, not lead-ins, and must survive.
  expect(stripReviewLeadIns('Topics: arrays and trees\nReal text')).toBe('Topics: arrays and trees\nReal text');
  expect(stripReviewLeadIns('Course code matters a lot\nReal text')).toBe('Course code matters a lot\nReal text');
});

test('no earlier-submissions box renders, even for a signed-in user with pending drafts', async () => {
  render(<ExamPaperCommunity user={{uid:'reader123'}} subject="MGT611" term="midterm"/>);
  expect(await screen.findByText('Previously shared MGT611 final exam review')).toBeInTheDocument();
  expect(screen.queryByText('Your earlier submissions')).not.toBeInTheDocument();
  expect(screen.queryByText('An older privately submitted paper review')).not.toBeInTheDocument();
  expect(screen.queryByText('Awaiting publication')).not.toBeInTheDocument();
  expect(screen.queryByText('Use this text in a new review')).not.toBeInTheDocument();
});

test('the top share bar and the card actions stay in one row on a phone-width screen', () => {
  // jsdom has no layout engine, so the row behaviour is asserted from the
  // stylesheets that ship: no rule may force the buttons full-width/stacked.
  const communityCss = readFileSync(path.join(process.cwd(),'src/exam-paper-community.css'),'utf8');
  expect(communityCss).not.toContain('.edx-paper-card-actions>*{min-width:100%}');
  expect(communityCss).toContain('.edx-exam .edx-paper-card-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))');
  const hubCss = readFileSync(path.join(process.cwd(),'src/exam-prep-hub.css'),'utf8');
  const mobile = hubCss.slice(hubCss.indexOf('@media (max-width: 560px)'));
  expect(mobile).toContain('.edx-share-bar-btn { flex: 1 1 0;');
  expect(mobile).toContain('white-space: nowrap;');
});

test('Firestore allows student submissions without attachments and private lookup for prior drafts',()=>{
  const rules = readFileSync(path.join(process.cwd(),'firestore.rules'),'utf8');
  const start = rules.indexOf('match /artifacts/edunexus-live/public/data/examCommunityReviews/{reviewId}');
  const end = rules.indexOf('// Moderated reviews',start);
  const publicRules=rules.slice(start,end);
  const create=publicRules.slice(publicRules.indexOf('allow create:'),publicRules.indexOf('allow update:'));
  expect(create).toContain("'examAt', 'sharedBy', 'difficulty', 'topics', 'summary', 'createdAt'");
  const requiredFields = create.split('keys().hasAll([')[1]?.split('])')[0];
  expect(requiredFields).toBeDefined();
  expect(requiredFields).not.toContain("'paperName'");
  expect(create).toContain("!request.resource.data.keys().hasAny(['paperName', 'paperPath', 'paperUrl'])");
  const prior = rules.slice(rules.indexOf('match /artifacts/edunexus-live/public/data/examReviewSubmissions'),start);
  expect(prior).toContain("resource.data.userId == request.auth.uid");
});
