import React from 'react';

// Shared loading placeholder for the Paper Reviews feed: three pulsing
// placeholder cards. Used both by ExamPaperCommunity while reviews load
// and by the ExamPrepHub Suspense fallback while the reviews chunk loads,
// so the page never shows a plain "Loading…" text on its own.
export default function PaperReviewsSkeleton() {
  return <div className="edx-paper-skeleton" role="status"><span>Loading student reviews…</span>{[0, 1, 2].map(i => <div key={i} className="edx-paper-skeleton-card" aria-hidden="true"><span className="edx-paper-skeleton-line edx-paper-skeleton-line--title" /><span className="edx-paper-skeleton-line" /><span className="edx-paper-skeleton-line edx-paper-skeleton-line--short" /></div>)}</div>;
}
