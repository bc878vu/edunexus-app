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
  // The share/copy text carries the FORMATTED review: lead-ins stripped,
  // lists split — the same text the card shows. The "*Paper Content:*"
  // header the share template prints is still there; the stored
  // "Topics:CS401" lead-in line is not.
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  expect(share).toHaveAttribute('href', expect.stringContaining('Paper%20Content'));
  expect(share.getAttribute('href')).not.toContain('Topics%3ACS401');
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

test('a run-on numbered review (R33) renders as a clean list, one question per line', async () => {
  // R33 (ISL202, Sandal, 07-12-2026): 28 MCQs in one raw line. Before the
  // format fix the card showed the whole blob; now it is a real list.
  const r33 = "1.How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6) 2 Assalam-o-Alaikum ka tarjuma. (May Allah Bless you) 3.Proportion of Ushr on rain fed land. (10% or 1/10) 4.Author of Mustadarik \"Ala Al-Sahihain\". (Imam Hakim) 5.Root word of Zakat.(Zaka) 6.Juzu ka similar word kia hai?(jamay ye confirm nhi) 7.Meaning Of Sunaah.(See at Right path or way) 8.Relation of Hazrat Hafsa RA with Hazrat Umar Farooq RA.(Daughter) 9.according to verse, a person who hurts the beings of allah will be? 10.First primary source of Exegesis(tafseer). (Answer= Holy Quran) 11.Meaning of sectarianism?( to consider oneself right and others wrong) 12.The Punishment in Islam for the married person who commits adultery? (Death stoned ya punishment tha.) 13.According to hadith, the method of earning must be? (decent nhi tha options mai tou uske similar words search karke jayega) 14.According to hadith, who has taken the responsibility to protect the Holy Quran? (Allah Almighty) 15.Jews and Christians are called? (People of the Book) 16.Second primary source of Exegesis(tafseer). (Answer= The Sunnah) 17.which of the following hadith book does not have explanation,exegesis? (jama al tirmidhi, sunan abi dawood, musnad?) ye bhi aik aesa aya tha 18.The people who will be covered by a cloth of fire is? (Disbelievers) 19.According to hadith, he should love (Prophet Muhammad S.A.W.) iss ka bhi tha aik. 20.The false accusation of adultery in islam is called? (Had-e-Qadhf) 21.Prophet (P.B.U.H.) performed the Asr prayer Prior visiting the tribe of? (Banu Quraizah) 22. According to hadith saying tha uss hadith mai ke andar jiska answer tha (Wait for Prophet P.B.U.H to come outside) 23. aur bhi the jaise believe in oneness of Allah, 24.koi musalmaan kisi bhi musalam ko apni zabaan ya hath se zulm nahi ya karega hurt nhi karega (isska tarjuma tha aur word dekar pochaa gaya tha ye hand yani hath wala word tha). 25.root word of islam 26.istihad ki meaning but alag wordings diye huye the sabke tou yaad rakhe ke similar words zarur dekh kar jaye. 27.aik tha ke ayat thi uska tarjuma batana tha aur tarjuma tha ke allah aur uske rasool par yaqeen hona aur jihad karna 28.aik sawaal teacher aur student se related tha mujhe wo names bilkul yaad nhi. zaida tar ayats aur hadiths thi evenly tha paper. maine sab cheezon se tyari ki thi but mostly har file mai question repeated the tou unka kuch faida nhi hua.";
  listCommunityReviews.mockResolvedValue([posted('r33', 'ISL202', 'midterm', r33)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="ISL202" term="midterm"/>);
  expect(await screen.findByText('How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)')).toBeInTheDocument();
  const items = document.querySelectorAll('.edx-paper-list li');
  expect(items).toHaveLength(28);
  expect(items[0].textContent).toBe('How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)');
  expect(items[1].textContent).toBe('Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)');
  expect(items[27].textContent).toContain('aik sawaal teacher aur student se related tha');
  // No single element holds two questions any more — the raw blob is gone.
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('(6) 2 Assalam');
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('1.How many attributes');
});

test('per-review Share carries the formatted R33 list, not the raw blob', async () => {
  const r33 = "1.How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6) 2 Assalam-o-Alaikum ka tarjuma. (May Allah Bless you) 3.Proportion of Ushr on rain fed land. (10% or 1/10) 4.Author of Mustadarik \"Ala Al-Sahihain\". (Imam Hakim) 5.Root word of Zakat.(Zaka) 6.Juzu ka similar word kia hai?(jamay ye confirm nhi) 7.Meaning Of Sunaah.(See at Right path or way) 8.Relation of Hazrat Hafsa RA with Hazrat Umar Farooq RA.(Daughter) 9.according to verse, a person who hurts the beings of allah will be? 10.First primary source of Exegesis(tafseer). (Answer= Holy Quran) 11.Meaning of sectarianism?( to consider oneself right and others wrong) 12.The Punishment in Islam for the married person who commits adultery? (Death stoned ya punishment tha.) 13.According to hadith, the method of earning must be? (decent nhi tha options mai tou uske similar words search karke jayega) 14.According to hadith, who has taken the responsibility to protect the Holy Quran? (Allah Almighty) 15.Jews and Christians are called? (People of the Book) 16.Second primary source of Exegesis(tafseer). (Answer= The Sunnah) 17.which of the following hadith book does not have explanation,exegesis? (jama al tirmidhi, sunan abi dawood, musnad?) ye bhi aik aesa aya tha 18.The people who will be covered by a cloth of fire is? (Disbelievers) 19.According to hadith, he should love (Prophet Muhammad S.A.W.) iss ka bhi tha aik. 20.The false accusation of adultery in islam is called? (Had-e-Qadhf) 21.Prophet (P.B.U.H.) performed the Asr prayer Prior visiting the tribe of? (Banu Quraizah) 22. According to hadith saying tha uss hadith mai ke andar jiska answer tha (Wait for Prophet P.B.U.H to come outside) 23. aur bhi the jaise believe in oneness of Allah, 24.koi musalmaan kisi bhi musalam ko apni zabaan ya hath se zulm nahi ya karega hurt nhi karega (isska tarjuma tha aur word dekar pochaa gaya tha ye hand yani hath wala word tha). 25.root word of islam 26.istihad ki meaning but alag wordings diye huye the sabke tou yaad rakhe ke similar words zarur dekh kar jaye. 27.aik tha ke ayat thi uska tarjuma batana tha aur tarjuma tha ke allah aur uske rasool par yaqeen hona aur jihad karna 28.aik sawaal teacher aur student se related tha mujhe wo names bilkul yaad nhi. zaida tar ayats aur hadiths thi evenly tha paper. maine sab cheezon se tyari ki thi but mostly har file mai question repeated the tou unka kuch faida nhi hua.";
  listCommunityReviews.mockResolvedValue([posted('r33', 'ISL202', 'midterm', r33)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="ISL202" term="midterm"/>);
  expect(await screen.findByText('How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)')).toBeInTheDocument();
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  const text = new URL(share.getAttribute('href')).searchParams.get('text');
  expect(text).toContain('1. How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)\n2. Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)');
  expect(text).not.toContain('(6) 2 Assalam');
  expect(text).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
  expect(text).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
});

test('labelled sections render with a section title and a list', async () => {
  const raw = 'Short Questions: Q1: Which model is most expensive? Q2: How many types of backup are there? Long Questions: Q1: Fill the comparison table.';
  listCommunityReviews.mockResolvedValue([posted('sec', 'CS205', 'midterm', raw)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="CS205" term="midterm"/>);
  expect(await screen.findByText('Which model is most expensive?')).toBeInTheDocument();
  expect(screen.getByText('Short Questions')).toBeInTheDocument();
  expect(screen.getByText('Long Questions')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-list li')).toHaveLength(3);
});

test('R182 renders S/Q + L/Q as numbered lists and unnumbered MCQs as bullets', async () => {
  // R182 (BT611, Anonymous, 9:30 AM, 07-12-2026): MCQs as run-on prose,
  // S/Q and L/Q in "N:" form. Before the round-2 fix the card was one blob.
  const r182 = "MCQs:from ppts. is the application of Food science and engineering principles to the processing packaging and storage of food. Crude fat is also called........ is the essential component of both blood and muscle pigments. Brain's principle neurotransmitter is ....... UHT stands for...... Bran is the outer chafft coat that covers the ....... The specific gravity of oils and fats is ...... S/Q: 1: Composition of food matrix. 2:Heat methods to prevent microbial growth. 3:Purpose of cheddaring in cheddar cheese making. L/Q: 1:Note on Vitamin E. 2:Name five fermented dairy products. 3:Detection of amylase in milk.";
  listCommunityReviews.mockResolvedValue([posted('r182', 'BT611', 'midterm', r182)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="BT611" term="midterm"/>);
  expect(await screen.findByText('from ppts.')).toBeInTheDocument();
  expect(screen.getByText('MCQs')).toBeInTheDocument();
  expect(screen.getByText('Short Questions')).toBeInTheDocument();
  expect(screen.getByText('Long Questions')).toBeInTheDocument();
  const bullets = document.querySelectorAll('.edx-paper-bullets li');
  expect(bullets).toHaveLength(8);
  expect(bullets[0].textContent).toBe('from ppts.');
  expect(bullets[2].textContent).toBe('Crude fat is also called........');
  expect(bullets[7].textContent).toBe('The specific gravity of oils and fats is ......');
  expect(document.querySelectorAll('.edx-paper-list li')).toHaveLength(6);
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('S/Q:');
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('L/Q:');
  // The share carries the same formatted text (bullets + numbered lists).
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  const text = new URL(share.getAttribute('href')).searchParams.get('text');
  expect(text).toContain('MCQs:\n• from ppts.\n• is the application of Food science and engineering principles');
  expect(text).toContain('Short Questions:\n1. Composition of food matrix.\n2. Heat methods to prevent microbial growth.\n3. Purpose of cheddaring in cheddar cheese making.');
  expect(text).toContain('Long Questions:\n1. Note on Vitamin E.\n2. Name five fermented dairy products.\n3. Detection of amylase in milk.');
  expect(text).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
  expect(text).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
});

test('R198 renders 14 MCQ bullets, numbered short/long lists and a Tip paragraph', async () => {
  // R198 (BT611T, Anonymous, 07-12-2026): the Tip line must not be
  // swallowed into the last Long Question.
  const r198 = "MCQs: Which product is made by lactic acid bacteria? Milk is heated at 132°C for a second in which process? (pasteurization / UHT / none / all) ___ became widely used in 1950s (fridges / incubators / oven / all). Kjeldahl method ka year. Example of back slopping (yogurt from milk / yogurt from whey ...). Which cheese is harder? Bran covers which layer? ___ makes the backbone of protein (primary / secondary / tertiary / quaternary structure). ___ cannot be further hydrolyzed (monosaccharide / polysaccharide / disaccharide). Heating material up to or below 100 is ___. Vitamin for formation of bones and teeth (A / K / E / D). Concentration of salt in cheddar cheese. A key enzyme of the nervous system (acetylcholine esterase). Application of food science and engineering to selection, preservation etc. (food technology). Short Questions: 1. What is cellulose and why is it important? 2. Which factors affect cheese making? 3. Standardization of milk for cheese making. Long Questions: 1. Spoilage of fish. 2. Name 10 trace elements. 3. Enzymes and their role in food. Tip: Subjective Mughal special file se, subjective aur objective Miss hidden file se. MCQs ke liye handouts aur ChatGPT interactive quizzes.";
  listCommunityReviews.mockResolvedValue([posted('r198', 'BT611T', 'midterm', r198)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="BT611T" term="midterm"/>);
  expect(await screen.findByText('Which product is made by lactic acid bacteria?')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-bullets li')).toHaveLength(14);
  expect(document.querySelectorAll('.edx-paper-list li')).toHaveLength(6);
  expect(screen.getByText(/Tip: Subjective Mughal special file se/)).toBeInTheDocument();
  // The Tip line is a paragraph after the Long Questions list, not an
  // item inside it.
  const listItems = document.querySelectorAll('.edx-paper-list li');
  expect(listItems[5].textContent).toBe('Enzymes and their role in food.');
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('role in food. Tip:');
});

test('R216 renders Long headings, worked lines, dash bullets and the second-review appendix', async () => {
  // R216 (MTH401, Anonymous, 11:00 AM, 07-12-2026): a solved paper with
  // real line breaks. Before the round-3 fix the card was one raw blob.
  const r216 = `SOLVED - Midterm Current Paper, Fall 2026. Solved and verified with a computer algebra system. The second long question is incomplete in the shared post (its second equation was cut off), so it is answered with the method and the consistency test that the question asks for.
Long 1 - Eigenvalues of A = [1 0 -1; -1 2 -1; 0 1 2]
Eigenvalues lambda are the roots of the characteristic equation det(A - lambda I) = 0.
| 1-lambda 0 -1 |
| -1 2-lambda -1 | = 0
| 0 1 2-lambda |
Expanding along the first row:
(1 - lambda)[(2 - lambda)(2 - lambda) - (-1)(1)] - det[[-1, 2-lambda],[0, 1]]
= (1 - lambda)[(2 - lambda)^2 + 1] + 1
= (1 - lambda)(lambda^2 - 4 lambda + 5) + 1
= -lambda^3 + 5 lambda^2 - 9 lambda + 6 = 0
lambda^3 - 5 lambda^2 + 9 lambda - 6 = 0
lambda = 2 is a root (8 - 20 + 18 - 6 = 0), so factor out (lambda - 2):
(lambda - 2)(lambda^2 - 3 lambda + 3) = 0
So lambda = 2, or lambda^2 - 3 lambda + 3 = 0. By the quadratic formula:
lambda = [3 +/- sqrt(9 - 12)] / 2 = [3 +/- sqrt(-3)] / 2 = 3/2 +/- i sqrt(3)/2
Answer: the eigenvalues are lambda1 = 2, lambda2 = 3/2 + i sqrt(3)/2, lambda3 = 3/2 - i sqrt(3)/2. One eigenvalue is real (2) and the other two form a complex conjugate pair.
Long 2 - Does the system have a solution? (question incomplete in the post)
The shared post gives only the first equation, X1 + X2 = 6, and the start of the second, 2X1 + 3X2 + ..., so the full system cannot be solved numerically from the post. The method the question tests is the consistency test for a system of linear equations:
- Write the augmented matrix [A | b] of the system and reduce it to row echelon form by Gaussian elimination.
- If a row becomes [0 0 ... 0 | c] with c not equal to 0, the system is inconsistent and has NO solution.
- If no such row appears, the system is consistent and has a solution. If rank(A) = rank([A | b]) = number of unknowns, the solution is unique; if rank(A) = rank([A | b]) < number of unknowns, there are infinitely many solutions (free variables).
Applied to the visible part: from X1 + X2 = 6 and 2X1 + 3X2 + ... (second equation cut off), the two equations are consistent unless the second equation reduces to a contradiction such as 0 = 5. With the full second equation, reduce the augmented matrix and check for a row of the form [0 0 | non-zero]: if it appears there is no solution, otherwise there is a solution (unique if the two equations are independent, which they are here, since the coefficients are not proportional).
Long 3 - Solve dy/dx + 2x^2 + y = 0, y(0) = 1
Rewrite as a first-order linear equation:
dy/dx + y = -2x^2
The integrating factor is:
mu(x) = e^(integral of 1 dx) = e^x
Multiply through by e^x:
e^x dy/dx + e^x y = -2x^2 e^x
d/dx (y e^x) = -2x^2 e^x
Integrate both sides. Using integration by parts, integral of x^2 e^x dx = e^x (x^2 - 2x + 2), so:
y e^x = -2 e^x (x^2 - 2x + 2) + C
y = -2x^2 + 4x - 4 + C e^-x
Apply the initial condition y(0) = 1:
1 = -4 + C, so C = 5
Answer:
y = -2x^2 + 4x - 4 + 5 e^-x
Check: y(0) = -4 + 5 = 1, as required. (Solution verified with a computer algebra system.)
Additional answers from a second review (1:00 PM check)
Second Review - Converting a differential equation to general form
The general (standard) form of a first-order linear differential equation is dy/dx + P(x) y = Q(x). Example from the paper's own Long 3: dy/dx + 2x^2 + y = 0 becomes dy/dx + y = -2x^2, so P(x) = 1 and Q(x) = -2x^2. Once the equation is in this form, the integrating factor is e^(integral of P(x) dx) = e^x, and the solution follows as in Long 3 of the main paper: y = -2x^2 + 4x - 4 + 5 e^-x.
Second Review - Annihilator operator
For a linear differential equation with constant coefficients, the annihilator of a function is a differential operator D (where D = d/dx) that sends the function to zero: (D - a) annihilates e^(a x); D^(n + 1) annihilates any polynomial of degree n; (D^2 + b^2) annihilates sin(b x) and cos(b x). Method: apply the annihilator of the right-hand side to both sides of the equation; the result is a homogeneous equation whose solution contains the particular solution. Example: y'' - 3y' + 2y = e^(3x). The annihilator of e^(3x) is (D - 3), so applying it gives (D - 3)(D - 1)(D - 2) y = 0, and the particular solution has the form y = A e^(3x). Substituting it back: (9A - 9A + 2A) e^(3x) = e^(3x), so 2A = 1 and A = 1/2, giving the particular solution y = (1/2) e^(3x).`;
  listCommunityReviews.mockResolvedValue([posted('r216', 'MTH401', 'midterm', r216)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="MTH401" term="midterm"/>);
  expect(await screen.findByText('Long 1 - Eigenvalues of A = [1 0 -1; -1 2 -1; 0 1 2]')).toBeInTheDocument();
  expect(screen.getByText('Long 2 - Does the system have a solution? (question incomplete in the post)')).toBeInTheDocument();
  expect(screen.getByText('Long 3 - Solve dy/dx + 2x^2 + y = 0, y(0) = 1')).toBeInTheDocument();
  expect(screen.getByText('Additional answers from a second review (1:00 PM check)')).toBeInTheDocument();
  expect(screen.getByText('Second Review - Converting a differential equation to general form')).toBeInTheDocument();
  expect(screen.getByText('Second Review - Annihilator operator')).toBeInTheDocument();
  expect(document.querySelectorAll('.edx-paper-subhead')).toHaveLength(5);
  const bullets = document.querySelectorAll('.edx-paper-bullets li');
  expect(bullets).toHaveLength(3);
  expect(bullets[0].textContent).toBe('Write the augmented matrix [A | b] of the system and reduce it to row echelon form by Gaussian elimination.');
  expect(document.querySelector('.edx-paper-content').textContent).toContain('y = -2x^2 + 4x - 4 + 5 e^-x');
  expect(document.querySelector('.edx-paper-content').textContent).toContain('Answer: the eigenvalues are lambda1 = 2, lambda2 = 3/2 + i sqrt(3)/2, lambda3 = 3/2 - i sqrt(3)/2.');
  // The share carries the same formatted text (headings + bullets + appendix).
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  const text = new URL(share.getAttribute('href')).searchParams.get('text');
  expect(text).toContain('Long 1 - Eigenvalues of A = [1 0 -1; -1 2 -1; 0 1 2]');
  expect(text).toContain('• Write the augmented matrix [A | b] of the system and reduce it to row echelon form by Gaussian elimination.');
  expect(text).toContain('Additional answers from a second review (1:00 PM check)\nSecond Review - Converting a differential equation to general form');
  expect(text).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
  expect(text).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
});

test('R158 renders Objectives/Subjective sections and bare "Q." items as a numbered list', async () => {
  // R158 (CS507, Anonymous, 9:30 AM, 07-12-2026): period section labels
  // and "Q." questions. Before the round-4 fix the card was one blob.
  const r158 = 'Objectives. Mostly from handouts. 1 or 2 conceptual agy the. Subjective. Mostly conceptual questions. Q. List the four types of individual rational decision making model. Q. Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the Q. A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into? Q. A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc';
  listCommunityReviews.mockResolvedValue([posted('r158', 'CS507', 'midterm', r158)]);
  listLegacyReviews.mockResolvedValue([]);
  render(<ExamPaperCommunity user={null} subject="CS507" term="midterm"/>);
  expect(await screen.findByText('Mostly from handouts. 1 or 2 conceptual agy the.')).toBeInTheDocument();
  expect(screen.getByText('Objectives')).toBeInTheDocument();
  expect(screen.getByText('Subjective')).toBeInTheDocument();
  const items = document.querySelectorAll('.edx-paper-list li');
  expect(items).toHaveLength(4);
  expect(items[0].textContent).toBe('List the four types of individual rational decision making model.');
  expect(items[1].textContent).toBe('Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the');
  expect(items[2].textContent).toBe('A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into?');
  expect(items[3].textContent).toBe('A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc');
  expect(document.querySelector('.edx-paper-content').textContent).not.toContain('Objectives. Mostly');
  // The share carries the same formatted text (sections + Q-list).
  const share = screen.getAllByRole('link', { name: /Share on WhatsApp/ })[0];
  const text = new URL(share.getAttribute('href')).searchParams.get('text');
  expect(text).toContain('Objectives:\nMostly from handouts. 1 or 2 conceptual agy the.');
  expect(text).toContain('Subjective:\nMostly conceptual questions.\nQ1: List the four types of individual rational decision making model.\nQ2: Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the\nQ3: A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into?\nQ4: A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc');
  expect(text).toContain('Join our WhatsApp Channel: https://whatsapp.com/channel/0029VbCDeqjG3R3aB64KIz45');
  expect(text).toContain('Join our WhatsApp Group: https://chat.whatsapp.com/FqHhC0eSiD44IC0tLUMGPM?s=cl&p=a&iam=2');
});
