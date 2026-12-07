import React from 'react';

// Shared loading placeholder for the Paper Reviews feed: three pulsing
// placeholder cards. Used both by ExamPaperCommunity while reviews load
// and by the ExamPrepHub Suspense fallback while the reviews chunk loads,
// so the page never shows a plain "Loading…" text on its own. The cards
// carry NO aria-hidden: they are empty generics (screen readers ignore
// them), but a page-content read via the accessibility tree must still see
// placeholder elements next to the loading text. Their visible look comes
// from src/index.css (first paint) plus the lazy reviews stylesheets.
export default function PaperReviewsSkeleton() {
  return <div className="edx-paper-skeleton" role="status"><span>Loading student reviews…</span>{[0, 1, 2].map(i => <div key={i} className="edx-paper-skeleton-card"><span className="edx-paper-skeleton-line edx-paper-skeleton-line--title" /><span className="edx-paper-skeleton-line" /><span className="edx-paper-skeleton-line edx-paper-skeleton-line--short" /></div>)}</div>;
}
