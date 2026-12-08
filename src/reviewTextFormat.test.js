// Display-time formatter for paper reviews (Boss order 2026-12-07):
// raw submitted text must render as a clean numbered list with labelled
// sections — on the card and in the WhatsApp share — without changing any
// stored text. These tests pin the parsing rules and the verbatim guarantee.
import { formatReviewBlocks, formatReviewText, stripReviewLeadIns } from './reviewTextFormat';

// R33 (ISL202, Sandal, 07-12-2026): 28 numbered MCQs crammed into ONE
// line, exactly as submitted. The showcase case for this fix.
const R33 = "1.How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6) 2 Assalam-o-Alaikum ka tarjuma. (May Allah Bless you) 3.Proportion of Ushr on rain fed land. (10% or 1/10) 4.Author of Mustadarik \"Ala Al-Sahihain\". (Imam Hakim) 5.Root word of Zakat.(Zaka) 6.Juzu ka similar word kia hai?(jamay ye confirm nhi) 7.Meaning Of Sunaah.(See at Right path or way) 8.Relation of Hazrat Hafsa RA with Hazrat Umar Farooq RA.(Daughter) 9.according to verse, a person who hurts the beings of allah will be? 10.First primary source of Exegesis(tafseer). (Answer= Holy Quran) 11.Meaning of sectarianism?( to consider oneself right and others wrong) 12.The Punishment in Islam for the married person who commits adultery? (Death stoned ya punishment tha.) 13.According to hadith, the method of earning must be? (decent nhi tha options mai tou uske similar words search karke jayega) 14.According to hadith, who has taken the responsibility to protect the Holy Quran? (Allah Almighty) 15.Jews and Christians are called? (People of the Book) 16.Second primary source of Exegesis(tafseer). (Answer= The Sunnah) 17.which of the following hadith book does not have explanation,exegesis? (jama al tirmidhi, sunan abi dawood, musnad?) ye bhi aik aesa aya tha 18.The people who will be covered by a cloth of fire is? (Disbelievers) 19.According to hadith, he should love (Prophet Muhammad S.A.W.) iss ka bhi tha aik. 20.The false accusation of adultery in islam is called? (Had-e-Qadhf) 21.Prophet (P.B.U.H.) performed the Asr prayer Prior visiting the tribe of? (Banu Quraizah) 22. According to hadith saying tha uss hadith mai ke andar jiska answer tha (Wait for Prophet P.B.U.H to come outside) 23. aur bhi the jaise believe in oneness of Allah, 24.koi musalmaan kisi bhi musalam ko apni zabaan ya hath se zulm nahi ya karega hurt nhi karega (isska tarjuma tha aur word dekar pochaa gaya tha ye hand yani hath wala word tha). 25.root word of islam 26.istihad ki meaning but alag wordings diye huye the sabke tou yaad rakhe ke similar words zarur dekh kar jaye. 27.aik tha ke ayat thi uska tarjuma batana tha aur tarjuma tha ke allah aur uske rasool par yaqeen hona aur jihad karna 28.aik sawaal teacher aur student se related tha mujhe wo names bilkul yaad nhi. zaida tar ayats aur hadiths thi evenly tha paper. maine sab cheezon se tyari ki thi but mostly har file mai question repeated the tou unka kuch faida nhi hua.";

const listItems = (blocks) => blocks.filter(b => b.kind === 'list').flatMap(b => b.items);
const stripMarkers = (s) => s
  .replace(/(?:^|(?<=\s))Q\.?\d{1,2}[.):]\s*/g, ' ')
  .replace(/(?:^|(?<=\s))\d{1,2}[.)]\s*/g, ' ')
  .replace(/(?:^|(?<=\s))\d{1,2}\s+(?=[A-Z])/g, ' ')
  .replace(/\s+/g, ' ').trim();

test('R33 run-on numbered MCQs become one list of 28, one question per line', () => {
  const blocks = formatReviewBlocks(R33);
  expect(blocks).toHaveLength(1);
  expect(blocks[0].kind).toBe('list');
  expect(blocks[0].start).toBe(1);
  expect(blocks[0].items).toHaveLength(28);
  expect(blocks[0].items[0]).toBe('How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)');
  expect(blocks[0].items[1]).toBe('Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)');
  expect(blocks[0].items[2]).toBe('Proportion of Ushr on rain fed land. (10% or 1/10)');
  expect(blocks[0].items[8]).toBe('according to verse, a person who hurts the beings of allah will be?');
  expect(blocks[0].items[27]).toContain('aik sawaal teacher aur student se related tha');
  const text = formatReviewText(R33);
  const lines = text.split('\n');
  expect(lines).toHaveLength(28);
  expect(lines[0]).toBe('1. How many attributes of strong believers are mentioned in the Surah Al-Mumineen.(6)');
  expect(lines[1]).toBe('2. Assalam-o-Alaikum ka tarjuma. (May Allah Bless you)');
  expect(lines[27]).toMatch(/^28\. aik sawaal teacher aur student se related tha/);
});

test('formatting never drops, reorders or invents words', () => {
  const formatted = formatReviewText(R33);
  const deMarked = formatted.split('\n').map(l => l.replace(/^(?:Q\d+:|\d+\.)\s*/, '')).join(' ').replace(/\s+/g, ' ').trim();
  expect(deMarked).toBe(stripMarkers(R33));
});

test('paren-style markers (1) 2) ...) split, and numbers inside items do not', () => {
  const raw = '1) can we use XOR in complementaion notation? 2) computer hardware ky bary ma pucha gya tha 3)MIME use which protocol Ans:"SMTP" 4)which protocol is used for mail transfer "SMTP" 5)pixel stands for Ans: picture element 6)4 kilobytes equals to Ans:4096 bytes 7)7 bits( base 10 )notation represents 8)1/2 fractional ki kia bit pattern ho ga';
  const items = listItems(formatReviewBlocks(raw));
  expect(items).toHaveLength(8);
  expect(items[5]).toBe('4 kilobytes equals to Ans:4096 bytes');
  expect(items[6]).toBe('7 bits( base 10 )notation represents');
  expect(items[7]).toBe('1/2 fractional ki kia bit pattern ho ga');
});

test('inline Short/Long/MCQ sections become labelled sections with Q-lists', () => {
  const raw = 'CS205 - MIDTERM PAPER REVIEW. Date: 07 DECEMBER 2026. Time: 09:30 AM. Short Questions: Q1: Which redundant site model is the most expensive? Q2: How many types of backup are there? Q3: Identify the prerequisites. Long Questions: Q1: Fill the CIS vs DISA comparison table. Q2: Security hardening steps. Q3: Which backup location gives faster recovery? MCQs: From Handouts & Files.';
  const blocks = formatReviewBlocks(raw);
  expect(blocks[0]).toEqual({ kind: 'paragraph', text: 'CS205 - MIDTERM PAPER REVIEW. Date: 07 DECEMBER 2026. Time: 09:30 AM.' });
  expect(blocks[1].kind).toBe('section');
  expect(blocks[1].title).toBe('Short Questions');
  expect(blocks[1].blocks[0]).toEqual({ kind: 'list', start: 1, q: true, items: ['Which redundant site model is the most expensive?', 'How many types of backup are there?', 'Identify the prerequisites.'] });
  expect(blocks[2].title).toBe('Long Questions');
  expect(blocks[2].blocks[0].items).toHaveLength(3);
  expect(blocks[3].title).toBe('MCQs');
  expect(blocks[3].blocks[0]).toEqual({ kind: 'paragraph', text: 'From Handouts & Files.' });
  const text = formatReviewText(raw);
  expect(text).toContain('Short Questions:\nQ1: Which redundant site model is the most expensive?\nQ2: How many types of backup are there?');
  expect(text).toContain('Long Questions:\nQ1: Fill the CIS vs DISA comparison table.');
  expect(text).toContain('MCQs:\nFrom Handouts & Files.');
});

test('a section header on its own line starts a section', () => {
  const blocks = formatReviewBlocks('Paper was conceptual.\nMCQs\n1. First question\n2. Second question\nSubjective\n1. Explain the topic');
  expect(blocks[0]).toEqual({ kind: 'paragraph', text: 'Paper was conceptual.' });
  expect(blocks[1].title).toBe('MCQs');
  expect(blocks[1].blocks[0].items).toHaveLength(2);
  expect(blocks[2].title).toBe('Subjective');
  expect(blocks[2].blocks[0].items).toEqual(['Explain the topic']);
});

test('numbers in prose never become a list', () => {
  const prose = 'I have 2 brothers and 3 sisters, and I scored 10% or 1/10 in the quiz. The value was 3.5 and the paper was easy.';
  expect(formatReviewBlocks(prose)).toEqual([{ kind: 'paragraph', text: prose }]);
  expect(formatReviewText(prose)).toBe(prose);
  expect(formatReviewText('Paper was easy, all MCQs from handouts.')).toBe('Paper was easy, all MCQs from handouts.');
  // A single numbered item is not a list — it is already readable.
  expect(formatReviewBlocks('1. Only one question came from lecture 5.')).toEqual([{ kind: 'paragraph', text: '1. Only one question came from lecture 5.' }]);
  // A broken sequence (1, 2, 4) splits only the consecutive run.
  const broken = formatReviewBlocks('1. First 2. Second 4. Fourth');
  expect(broken).toEqual([
    { kind: 'list', start: 1, q: false, items: ['First', 'Second'] },
    { kind: 'paragraph', text: '4. Fourth' },
  ]);
});

test('a list followed by a closing paragraph keeps the paragraph separate', () => {
  const blocks = formatReviewBlocks('1. First question\n2. Second question\n\nThe paper was easy overall.');
  expect(blocks).toEqual([
    { kind: 'list', start: 1, q: false, items: ['First question', 'Second question'] },
    { kind: 'paragraph', text: 'The paper was easy overall.' },
  ]);
});

test('unparseable, empty and code-fenced text renders as-is', () => {
  expect(formatReviewBlocks('')).toEqual([]);
  expect(formatReviewBlocks(null)).toEqual([]);
  expect(formatReviewText('')).toBe('');
  // Code inside fences is never list-split — but the fence lines
  // themselves are not shown, and text outside the fences still formats.
  const code = '```\n1. a\n2. b\n```';
  expect(formatReviewBlocks(code)).toEqual([{ kind: 'paragraph', text: '1. a\n2. b' }]);
  expect(formatReviewText(code)).toBe('1. a\n2. b');
  const mixed = 'Q1. First question\nQ2. Second question\n\n```cpp\nint x = 1;\ncout << x;\n```\n\nQ3. Third question\nQ4. Fourth question';
  const mixedBlocks = formatReviewBlocks(mixed);
  expect(mixedBlocks[0]).toEqual({ kind: 'list', start: 1, q: true, items: ['First question', 'Second question'] });
  expect(mixedBlocks[1]).toEqual({ kind: 'paragraph', text: 'int x = 1;\ncout << x;' });
  expect(mixedBlocks[2]).toEqual({ kind: 'list', start: 3, q: true, items: ['Third question', 'Fourth question'] });
});

test('stripReviewLeadIns still strips only leading Paper Content / Topics lines', () => {
  expect(stripReviewLeadIns('Paper Content:\nTopics:CS401\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('📖 *Course Code* EDU405\n*Paper Content:*\nReal text')).toBe('Real text');
  expect(stripReviewLeadIns('Topics: arrays and trees\nReal text')).toBe('Topics: arrays and trees\nReal text');
  // Lead-ins are stripped before formatting, so the share text never
  // repeats the "*Paper Content:*" header the template already prints.
  expect(formatReviewText(stripReviewLeadIns('Paper Content:\n1. First 2. Second'))).toBe('1. First\n2. Second');
});

// ---------------------------------------------------------------------------
// Round 2 (2026-12-07): the "N:" shape and unnumbered MCQ prose.
// R182 (BT611, Anonymous, 9:30 AM, 07-12-2026) and R198 (BT611T,
// Anonymous, 07-12-2026) — exact stored texts, display only.
// ---------------------------------------------------------------------------

const R182 = "MCQs:from ppts. is the application of Food science and engineering principles to the processing packaging and storage of food. Crude fat is also called........ is the essential component of both blood and muscle pigments. Brain's principle neurotransmitter is ....... UHT stands for...... Bran is the outer chafft coat that covers the ....... The specific gravity of oils and fats is ...... S/Q: 1: Composition of food matrix. 2:Heat methods to prevent microbial growth. 3:Purpose of cheddaring in cheddar cheese making. L/Q: 1:Note on Vitamin E. 2:Name five fermented dairy products. 3:Detection of amylase in milk.";

const R198 = "MCQs: Which product is made by lactic acid bacteria? Milk is heated at 132°C for a second in which process? (pasteurization / UHT / none / all) ___ became widely used in 1950s (fridges / incubators / oven / all). Kjeldahl method ka year. Example of back slopping (yogurt from milk / yogurt from whey ...). Which cheese is harder? Bran covers which layer? ___ makes the backbone of protein (primary / secondary / tertiary / quaternary structure). ___ cannot be further hydrolyzed (monosaccharide / polysaccharide / disaccharide). Heating material up to or below 100 is ___. Vitamin for formation of bones and teeth (A / K / E / D). Concentration of salt in cheddar cheese. A key enzyme of the nervous system (acetylcholine esterase). Application of food science and engineering to selection, preservation etc. (food technology). Short Questions: 1. What is cellulose and why is it important? 2. Which factors affect cheese making? 3. Standardization of milk for cheese making. Long Questions: 1. Spoilage of fish. 2. Name 10 trace elements. 3. Enzymes and their role in food. Tip: Subjective Mughal special file se, subjective aur objective Miss hidden file se. MCQs ke liye handouts aur ChatGPT interactive quizzes.";

// Word-sequence check for sectioned reviews: section labels become their
// canonical titles ("S/Q:" -> "Short Questions:") and item markers are
// added, so strip both sides down to bare words and compare.
const wordsOfFormatted = (text) => text.split('\n')
  .filter((l) => !/^(MCQs|Short Questions|Long Questions|Subjective):$/.test(l.trim()))
  .map((l) => l.replace(/^(?:Q\d+:|\d+[.):]|•)\s*/, ''))
  .join(' ').replace(/\s+/g, ' ').trim();
const wordsOfRawSectioned = (raw) => raw
  .replace(/MCQs?:/gi, ' ')
  .replace(/S\/Q:/gi, ' ')
  .replace(/L\/Q:/gi, ' ')
  .replace(/Short Questions:/gi, ' ')
  .replace(/Long Questions:/gi, ' ')
  .replace(/(?:^|(?<=\s))Q\.?\d{1,2}[.):]\s*/g, ' ')
  .replace(/(?:^|(?<=\s))\d{1,2}[.):]\s*/g, ' ')
  .replace(/\s+/g, ' ').trim();

test('R182: S/Q + L/Q labels recognised, N: items split, MCQs become bullets', () => {
  const blocks = formatReviewBlocks(R182);
  expect(blocks).toHaveLength(3);
  expect(blocks[0]).toEqual({
    kind: 'section', title: 'MCQs',
    blocks: [{ kind: 'bullets', items: [
      'from ppts.',
      'is the application of Food science and engineering principles to the processing packaging and storage of food.',
      'Crude fat is also called........',
      'is the essential component of both blood and muscle pigments.',
      "Brain's principle neurotransmitter is .......",
      'UHT stands for......',
      'Bran is the outer chafft coat that covers the .......',
      'The specific gravity of oils and fats is ......',
    ] }],
  });
  expect(blocks[1]).toEqual({
    kind: 'section', title: 'Short Questions',
    blocks: [{ kind: 'list', start: 1, q: false, items: [
      'Composition of food matrix.',
      'Heat methods to prevent microbial growth.',
      'Purpose of cheddaring in cheddar cheese making.',
    ] }],
  });
  expect(blocks[2]).toEqual({
    kind: 'section', title: 'Long Questions',
    blocks: [{ kind: 'list', start: 1, q: false, items: [
      'Note on Vitamin E.',
      'Name five fermented dairy products.',
      'Detection of amylase in milk.',
    ] }],
  });
  const text = formatReviewText(R182);
  expect(text).toContain('MCQs:\n• from ppts.\n• is the application of Food science');
  expect(text).toContain('Short Questions:\n1. Composition of food matrix.\n2. Heat methods to prevent microbial growth.\n3. Purpose of cheddaring in cheddar cheese making.');
  expect(text).toContain('Long Questions:\n1. Note on Vitamin E.\n2. Name five fermented dairy products.\n3. Detection of amylase in milk.');
  expect(wordsOfFormatted(text)).toBe(wordsOfRawSectioned(R182));
});

test('R198: 14 MCQ bullets, numbered short/long lists, Tip stays a closing paragraph', () => {
  const blocks = formatReviewBlocks(R198);
  expect(blocks).toHaveLength(3);
  expect(blocks[0].title).toBe('MCQs');
  expect(blocks[0].blocks).toEqual([{ kind: 'bullets', items: [
    'Which product is made by lactic acid bacteria?',
    'Milk is heated at 132°C for a second in which process?',
    '(pasteurization / UHT / none / all) ___ became widely used in 1950s (fridges / incubators / oven / all).',
    'Kjeldahl method ka year.',
    'Example of back slopping (yogurt from milk / yogurt from whey ...).',
    'Which cheese is harder?',
    'Bran covers which layer?',
    '___ makes the backbone of protein (primary / secondary / tertiary / quaternary structure).',
    '___ cannot be further hydrolyzed (monosaccharide / polysaccharide / disaccharide).',
    'Heating material up to or below 100 is ___.',
    'Vitamin for formation of bones and teeth (A / K / E / D).',
    'Concentration of salt in cheddar cheese.',
    'A key enzyme of the nervous system (acetylcholine esterase).',
    'Application of food science and engineering to selection, preservation etc. (food technology).',
  ] }]);
  expect(blocks[1].blocks[0]).toEqual({ kind: 'list', start: 1, q: false, items: [
    'What is cellulose and why is it important?',
    'Which factors affect cheese making?',
    'Standardization of milk for cheese making.',
  ] });
  expect(blocks[2].blocks[0]).toEqual({ kind: 'list', start: 1, q: false, items: [
    'Spoilage of fish.',
    'Name 10 trace elements.',
    'Enzymes and their role in food.',
  ] });
  expect(blocks[2].blocks[1]).toEqual({ kind: 'paragraph', text: 'Tip: Subjective Mughal special file se, subjective aur objective Miss hidden file se. MCQs ke liye handouts aur ChatGPT interactive quizzes.' });
  const text = formatReviewText(R198);
  expect(text).toContain('Long Questions:\n1. Spoilage of fish.\n2. Name 10 trace elements.\n3. Enzymes and their role in food.\nTip: Subjective Mughal special file se');
  expect(wordsOfFormatted(text)).toBe(wordsOfRawSectioned(R198));
});

test('N: markers split, but times and years never become items', () => {
  const blocks = formatReviewBlocks('S/Q: 1: First item. 2:Second item. 3:Third item.');
  expect(blocks).toEqual([{
    kind: 'section', title: 'Short Questions',
    blocks: [{ kind: 'list', start: 1, q: false, items: ['First item.', 'Second item.', 'Third item.'] }],
  }]);
  // "09:30 AM" is a time, not item 9 — and a lone "07" is not a list.
  expect(formatReviewBlocks('Date: 07 DECEMBER 2026. Time: 09:30 AM.')).toEqual([
    { kind: 'paragraph', text: 'Date: 07 DECEMBER 2026. Time: 09:30 AM.' },
  ]);
  expect(formatReviewBlocks('Paper started at 1: 2026 results were out.')).toEqual([
    { kind: 'paragraph', text: 'Paper started at 1: 2026 results were out.' },
  ]);
  // Bare "S/Q" / "L/Q" on their own lines start sections too.
  const bare = formatReviewBlocks('MCQs\nFirst stem here. Second stem here.\nS/Q\n1: First short.\n2: Second short.');
  expect(bare[0].title).toBe('MCQs');
  expect(bare[0].blocks[0].kind).toBe('bullets');
  expect(bare[1].title).toBe('Short Questions');
  expect(bare[1].blocks[0].items).toEqual(['First short.', 'Second short.']);
});

test('a trailing Tip:/Note: after the last item is a closing paragraph, not part of the item', () => {
  const blocks = formatReviewBlocks('Long Questions: 1. Spoilage of fish. 2. Name 10 trace elements. 3. Enzymes and their role in food. Tip: Prepare from the special file.');
  expect(blocks[0].blocks).toEqual([
    { kind: 'list', start: 1, q: false, items: ['Spoilage of fish.', 'Name 10 trace elements.', 'Enzymes and their role in food.'] },
    { kind: 'paragraph', text: 'Tip: Prepare from the special file.' },
  ]);
  const noted = formatReviewBlocks('1. First question 2. Second question 3. Third question. Note: All questions came from lectures.');
  expect(noted).toEqual([
    { kind: 'list', start: 1, q: false, items: ['First question', 'Second question', 'Third question.'] },
    { kind: 'paragraph', text: 'Note: All questions came from lectures.' },
  ]);
});

test('sentence splitting never touches prose outside an MCQs section', () => {
  // A plain experience paragraph stays one paragraph, however many
  // sentences it holds.
  const prose = 'Paper bht easy tha. All questions came from handouts. I finished in 30 minutes.';
  expect(formatReviewBlocks(prose)).toEqual([{ kind: 'paragraph', text: prose }]);
  // An MCQs section with a single sentence stays a paragraph.
  expect(formatReviewBlocks('MCQs: From Handouts & Files.')).toEqual([
    { kind: 'section', title: 'MCQs', blocks: [{ kind: 'paragraph', text: 'From Handouts & Files.' }] },
  ]);
  // Decimals, temperatures, years and "etc." never break a split.
  const guarded = formatReviewBlocks('MCQs: Milk is heated at 132°C for a second. ___ became widely used in 1950s. The value was 3.5. Application to selection, preservation etc. (food technology).');
  expect(guarded[0].blocks).toEqual([{ kind: 'bullets', items: [
    'Milk is heated at 132°C for a second.',
    '___ became widely used in 1950s.',
    'The value was 3.5.',
    'Application to selection, preservation etc. (food technology).',
  ] }]);
});

// ---------------------------------------------------------------------------
// Round 3 (2026-12-07): solved papers (R216 MTH401, R217 CS101) and the
// audited recurring shapes. Exact stored texts, display only. The audit
// covered all 226 reviews in paper-reviews-2026-12-07.md: 74 had a
// structural signal and 71 now render structured; the 3 left as prose are
// "Subjective part also very easy 1. ..." (R163/R206, no colon, markers
// follow prose words) and R176 (a "3:8" ratio, not a list).
// ---------------------------------------------------------------------------

const R216 = `SOLVED - Midterm Current Paper, Fall 2026. Solved and verified with a computer algebra system. The second long question is incomplete in the shared post (its second equation was cut off), so it is answered with the method and the consistency test that the question asks for.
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

const R217 = `SOLVED - Midterm Current Paper, Fall 2026. Solved from the CS101 Introduction to Computing handout. Every program below was compiled and run with g++ and the output shown is the real run output, with the illustrative inputs stated in each program. The exact MCQs were not shared in the post, so no MCQ answers can be given here.
Short 1 - Swap two numbers using a third variable
The third variable holds one value while the two numbers are exchanged.
#include <iostream>
using namespace std;
int main() {
int a = 5, b = 10, temp;
temp = a;
a = b;
b = temp;
cout << "a = " << a << ", b = " << b << endl;
return 0;
}
Verified output (run with g++, inputs a = 5, b = 10):
a = 10, b = 5
Short 2 - Even and odd numbers from 1 to 20 using a for loop
A number is even when n % 2 == 0, and odd otherwise.
#include <iostream>
using namespace std;
int main() {
for (int i = 1; i <= 20; i++) {
if (i % 2 == 0)
cout << i << " is even" << endl;
else
cout << i << " is odd" << endl;
}
return 0;
}
Verified output (run with g++), first six lines:
1 is odd
2 is even
3 is odd
4 is even
5 is odd
6 is even
... and so on up to 20 is even.
Short 3 - Third short question
The third short question was not shown on the page where the paper was shared, so it cannot be answered here.
Long 1 - Check whether a number is prime
A prime number is greater than 1 and is divisible only by 1 and itself. The program tests division by every number from 2 up to n / 2.
#include <iostream>
using namespace std;
int main() {
int n = 17, i, isPrime = 1;
for (i = 2; i <= n / 2; i++) {
if (n % i == 0) { isPrime = 0; break; }
}
if (isPrime)
cout << n << " is prime" << endl;
else
cout << n << " is not prime" << endl;
return 0;
}
Verified output (run with g++, input 17):
17 is prime
Long 2 - Largest number among three numbers
Start by assuming the first number is the largest, then replace it whenever a bigger one is found.
#include <iostream>
using namespace std;
int main() {
int a = 12, b = 45, c = 23, largest = a;
if (b > largest) largest = b;
if (c > largest) largest = c;
cout << "Largest = " << largest << endl;
return 0;
}
Verified output (run with g++, inputs 12, 45, 23):
Largest = 45
Long 3 - Factorial of a number using a while loop
The factorial of n is 1 x 2 x 3 x ... x n. The while loop multiplies the running product by i and increases i until i passes n.
#include <iostream>
using namespace std;
int main() {
int n = 5, fact = 1, i = 1;
while (i <= n) {
fact = fact * i;
i++;
}
cout << "Factorial of " << n << " = " << fact << endl;
return 0;
}
Verified output (run with g++, input 5):
Factorial of 5 = 120`;

// Word check for solved papers: no numbered lists are produced, so the
// formatted text must contain exactly the raw words — only the "- " bullet
// markers become "•" bullets, which the formatted-side helper already
// strips. (The shared wordsOfRawSectioned also strips "(N)" markers,
// which would eat maths like "D^(n + 1)" — so solved papers use this
// lighter helper.)
const wordsOfRawSolved = (raw) => raw.replace(/^-\s+/gm, ' ').replace(/\s+/g, ' ').trim();

test('R216: solved paper renders as headings + worked lines + dash bullets + appendix section', () => {
  const blocks = formatReviewBlocks(R216);
  expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'heading', 'paragraph', 'heading', 'paragraph', 'bullets', 'paragraph', 'heading', 'paragraph', 'section']);
  expect(blocks[1]).toEqual({ kind: 'heading', text: 'Long 1 - Eigenvalues of A = [1 0 -1; -1 2 -1; 0 1 2]' });
  expect(blocks[2].text.split('\n')).toHaveLength(15);
  expect(blocks[2].text).toContain('Answer: the eigenvalues are lambda1 = 2, lambda2 = 3/2 + i sqrt(3)/2, lambda3 = 3/2 - i sqrt(3)/2.');
  expect(blocks[3]).toEqual({ kind: 'heading', text: 'Long 2 - Does the system have a solution? (question incomplete in the post)' });
  expect(blocks[5]).toEqual({ kind: 'bullets', items: [
    'Write the augmented matrix [A | b] of the system and reduce it to row echelon form by Gaussian elimination.',
    'If a row becomes [0 0 ... 0 | c] with c not equal to 0, the system is inconsistent and has NO solution.',
    'If no such row appears, the system is consistent and has a solution. If rank(A) = rank([A | b]) = number of unknowns, the solution is unique; if rank(A) = rank([A | b]) < number of unknowns, there are infinitely many solutions (free variables).',
  ] });
  expect(blocks[6].text).toContain('Applied to the visible part:');
  expect(blocks[7]).toEqual({ kind: 'heading', text: 'Long 3 - Solve dy/dx + 2x^2 + y = 0, y(0) = 1' });
  expect(blocks[8].text.split('\n')).toHaveLength(15);
  expect(blocks[8].text).toContain('y = -2x^2 + 4x - 4 + 5 e^-x');
  expect(blocks[9].title).toBe('Additional answers from a second review (1:00 PM check)');
  expect(blocks[9].blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'heading', 'paragraph']);
  expect(blocks[9].blocks[0]).toEqual({ kind: 'heading', text: 'Second Review - Converting a differential equation to general form' });
  expect(blocks[9].blocks[2]).toEqual({ kind: 'heading', text: 'Second Review - Annihilator operator' });
  expect(blocks[9].blocks[3].text).toContain('The annihilator of e^(3x) is (D - 3)');
  const text = formatReviewText(R216);
  expect(text).toContain('Long 1 - Eigenvalues of A = [1 0 -1; -1 2 -1; 0 1 2]');
  expect(text).toContain('• Write the augmented matrix [A | b] of the system and reduce it to row echelon form by Gaussian elimination.');
  expect(text).toContain('Additional answers from a second review (1:00 PM check)\nSecond Review - Converting a differential equation to general form');
  expect(wordsOfFormatted(text)).toBe(wordsOfRawSolved(R216));
});

test('R217: solved paper with code renders headings + code lines verbatim', () => {
  const blocks = formatReviewBlocks(R217);
  expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'heading', 'paragraph', 'heading', 'paragraph', 'heading', 'paragraph', 'heading', 'paragraph', 'heading', 'paragraph', 'heading', 'paragraph']);
  expect(blocks[1]).toEqual({ kind: 'heading', text: 'Short 1 - Swap two numbers using a third variable' });
  expect(blocks[2].text).toContain('#include <iostream>');
  expect(blocks[2].text).toContain('cout << "a = " << a << ", b = " << b << endl;');
  expect(blocks[2].text).toContain('Verified output (run with g++, inputs a = 5, b = 10):\na = 10, b = 5');
  expect(blocks[3]).toEqual({ kind: 'heading', text: 'Short 2 - Even and odd numbers from 1 to 20 using a for loop' });
  expect(blocks[5]).toEqual({ kind: 'heading', text: 'Short 3 - Third short question' });
  expect(blocks[7]).toEqual({ kind: 'heading', text: 'Long 1 - Check whether a number is prime' });
  expect(blocks[9]).toEqual({ kind: 'heading', text: 'Long 2 - Largest number among three numbers' });
  expect(blocks[11]).toEqual({ kind: 'heading', text: 'Long 3 - Factorial of a number using a while loop' });
  const text = formatReviewText(R217);
  expect(text).toContain('Short 1 - Swap two numbers using a third variable');
  expect(wordsOfFormatted(text)).toBe(wordsOfRawSolved(R217));
});

test('colon-introduced lists split: "3 marks questions: 1: ..." and "Subjective type: Q1. ..."', () => {
  const r9 = 'Mcqs from handouts. 3 marks questions: 1: Explain the terms Critical volume, Critical pressure, Critical temperature. 2: Examples of nearly reversible processes. 3: Four colligative properties. 5 marks questions: 1: Effect of temperature on heat capacity. 2: Points to be considered while writing thermochemical equations. 3: Effect of temperature and wavelength on refractive index.';
  const b9 = formatReviewBlocks(r9);
  expect(b9[0]).toEqual({ kind: 'paragraph', text: 'Mcqs from handouts. 3 marks questions:' });
  expect(b9[1]).toEqual({ kind: 'list', start: 1, q: false, items: ['Explain the terms Critical volume, Critical pressure, Critical temperature.', 'Examples of nearly reversible processes.', 'Four colligative properties. 5 marks questions:'] });
  expect(b9[2]).toEqual({ kind: 'list', start: 1, q: false, items: ['Effect of temperature on heat capacity.', 'Points to be considered while writing thermochemical equations.', 'Effect of temperature and wavelength on refractive index.'] });
  const r82 = 'Paper at 9:30 am. Objective sare ki sare handouts se hi thi. Subjective type: Q1. Difference BTW positive and negative consequences of baby faced people in interpersonal experiences? Q2. Difference btw experiment of Mundane or realism? Q3. What is a research question and how to write it uskae kuch points likhny thy ye handouts mein short question hai? Q4. Three points batanay thy Why lying is successful? Q5. Define Variable and write it\'s two types?';
  expect(formatReviewBlocks(r82)).toEqual([
    { kind: 'paragraph', text: 'Paper at 9:30 am. Objective sare ki sare handouts se hi thi. Subjective type:' },
    { kind: 'list', start: 1, q: true, items: ['Difference BTW positive and negative consequences of baby faced people in interpersonal experiences?', 'Difference btw experiment of Mundane or realism?', 'What is a research question and how to write it uskae kuch points likhny thy ye handouts mein short question hai?', 'Three points batanay thy Why lying is successful?', 'Define Variable and write it\'s two types?'] },
  ]);
});

test('parenthesised markers (1) (2) ... split without dangling parens', () => {
  const r19 = 'ENG201 - 7th Dec. (1) Memorandum is Breif, informal report. (2) with block format, all new paragraphs are left aligned (not indented). Short answers: (3) three implicit purposes of writing business documents. (4) three guidelines to compose concrete and convincing messages. Long questions answers: 5 True false in each Question. To everyone who is reading this review, Practice Paradox mcqs for concepts building. Read handouts thoroughly. Be conceptual. Read Headings and then sub-headings for short answers.';
  expect(formatReviewBlocks(r19)).toEqual([
    { kind: 'paragraph', text: 'ENG201 - 7th Dec.' },
    { kind: 'list', start: 1, q: false, items: ['Memorandum is Breif, informal report.', 'with block format, all new paragraphs are left aligned (not indented). Short answers:', 'three implicit purposes of writing business documents.', 'three guidelines to compose concrete and convincing messages. Long questions answers:', 'True false in each Question. To everyone who is reading this review, Practice Paradox mcqs for concepts building. Read handouts thoroughly. Be conceptual. Read Headings and then sub-headings for short answers.'] },
  ]);
  // R147: the same shape after a bare date prefix ("ENG201 -7th Dec (1) ...").
  const r147 = 'ENG201 -7th Dec (1) Memorandum is Breif, informal report (2) with block format, all new paragraphs are indented or start with 5 spaces (3) difference between chronological and non chronological reports (4) how to improve a business letter, (5) how to write a formal letter';
  expect(formatReviewBlocks(r147)).toEqual([
    { kind: 'paragraph', text: 'ENG201 -7th Dec' },
    { kind: 'list', start: 1, q: false, items: ['Memorandum is Breif, informal report', 'with block format, all new paragraphs are indented or start with 5 spaces', 'difference between chronological and non chronological reports', 'how to improve a business letter,', 'how to write a formal letter'] },
  ]);
});

test('"1-" dash markers and spaced "1 )" markers split, but date ranges never do', () => {
  expect(formatReviewBlocks('1- level order traversal batana tha? 2- array di thi os ko next() or remove() krna tha? 3- queue no thy? 4 - Bohat easy paper tha.')).toEqual([
    { kind: 'list', start: 1, q: false, items: ['level order traversal batana tha?', 'array di thi os ko next() or remove() krna tha?', 'queue no thy?', 'Bohat easy paper tha.'] },
  ]);
  expect(formatReviewBlocks('1 )backup types and type name 2) actively access configuration 3) backup ma sa some msqs tha')).toEqual([
    { kind: 'list', start: 1, q: false, items: ['backup types and type name', 'actively access configuration', 'backup ma sa some msqs tha'] },
  ]);
  expect(formatReviewBlocks('Paper on 07-12-2026 was easy. Lectures 1-5 covered.')).toEqual([
    { kind: 'paragraph', text: 'Paper on 07-12-2026 was easy. Lectures 1-5 covered.' },
  ]);
});

test('SQ/LQ labels and Objective/Subjective Part sections split', () => {
  const r181 = 'Aoa everyone Eng 509 Date: 7 dec Time: 12.30 Mcqs almost files and some from handouts SQ 1.define morphemes 2.Define inflection 3.three borrowed language LQ 1.five nouns of regular inflection 2.undeciable step process Ak yaad ni Objective and subjective 80% mam ki files s cover ho gya tha';
  const b = formatReviewBlocks(r181);
  expect(b[0]).toEqual({ kind: 'paragraph', text: 'Aoa everyone Eng 509 Date: 7 dec Time: 12.30 Mcqs almost files and some from handouts' });
  expect(b[1]).toEqual({ kind: 'section', title: 'Short Questions', blocks: [{ kind: 'list', start: 1, q: false, items: ['define morphemes', 'Define inflection', 'three borrowed language'] }] });
  expect(b[2].title).toBe('Long Questions');
  expect(b[2].blocks[0].items[0]).toBe('five nouns of regular inflection');
  const r95 = 'Paper bhtt easy tha sara paper handouts or short notes sa aya tha sab mcqs conceptual tha. Subjective part: 1. Advantages of buying a franchise. 2. Wantrepreneurs and their characteristics. 3. Co- entrepreneurs. 4. Women entrepreneurs and the factors that raise women entrepreneurs other then social media. 5. Piggy bank franchise.';
  expect(formatReviewBlocks(r95)[1]).toEqual({ kind: 'section', title: 'Subjective', blocks: [{ kind: 'list', start: 1, q: false, items: ['Advantages of buying a franchise.', 'Wantrepreneurs and their characteristics.', 'Co- entrepreneurs.', 'Women entrepreneurs and the factors that raise women entrepreneurs other then social media.', 'Piggy bank franchise.'] }] });
  // "S.Qs:" / "L.Q:" dotted abbreviations are sections too.
  expect(formatReviewBlocks('S.Qs: 1. First short. 2. Second short.')[0].title).toBe('Short Questions');
  expect(formatReviewBlocks('L.Q: 1. First long. 2. Second long.')[0].title).toBe('Long Questions');
});

test('"N:" items may start with a single digit word, but never a time or a year', () => {
  expect(formatReviewBlocks('Short question 1 : 5 disadvantage of Diversity? 2 : which is the best way to collect information?')).toEqual([
    { kind: 'paragraph', text: 'Short question' },
    { kind: 'list', start: 1, q: false, items: ['5 disadvantage of Diversity?', 'which is the best way to collect information?'] },
  ]);
});

test('a label word between two lists stays with the second list', () => {
  const r132 = 'Paper allhumdillah acha ho gya Short questions 1- Difference between memorandum and letter 2- Write a note on chronological order Long question 1- write a note on classification 2- write a letter to your friend who got distinction in exam';
  const b = formatReviewBlocks(r132);
  expect(b[0]).toEqual({ kind: 'paragraph', text: 'Paper allhumdillah acha ho gya' });
  expect(b[1]).toEqual({ kind: 'paragraph', text: 'Short questions' });
  expect(b[2]).toEqual({ kind: 'list', start: 1, q: false, items: ['Difference between memorandum and letter', 'Write a note on chronological order'] });
  expect(b[3]).toEqual({ kind: 'paragraph', text: 'Long question' });
  expect(b[4]).toEqual({ kind: 'list', start: 1, q: false, items: ['write a note on classification', 'write a letter to your friend who got distinction in exam'] });
});

test('dash bullets form for method steps, but maths lines never become bullets', () => {
  const steps = 'The method is:\n- Write the augmented matrix [A | b] of the system and reduce it to row echelon form.\n- If a row becomes [0 0 ... 0 | c] with c not equal to 0, the system is inconsistent.\n- If no such row appears, the system is consistent.';
  expect(formatReviewBlocks(steps)).toEqual([
    { kind: 'paragraph', text: 'The method is:' },
    { kind: 'bullets', items: [
      'Write the augmented matrix [A | b] of the system and reduce it to row echelon form.',
      'If a row becomes [0 0 ... 0 | c] with c not equal to 0, the system is inconsistent.',
      'If no such row appears, the system is consistent.',
    ] },
  ]);
  // Maths lines starting with "- " stay in the paragraph.
  const maths = 'Solve (1 - lambda)[(2 - lambda)^2 + 1] = 0\n- lambda^3 + 5 lambda^2 - 9 lambda + 6 = 0\n- 2x^2 + 4x - 4 = 0';
  expect(formatReviewBlocks(maths)).toEqual([{ kind: 'paragraph', text: maths }]);
});

test('question headings need a dash/colon and a short title; "Short 1 similarities" is not one', () => {
  // No dash/colon after the number -> prose, not a heading or a list.
  expect(formatReviewBlocks('Short 1 similarities qualitative or quantitative 2 dept of health 3 types of research')).toEqual([
    { kind: 'paragraph', text: 'Short 1 similarities qualitative or quantitative 2 dept of health 3 types of research' },
  ]);
  // Two headings crammed on one line are not headings — they fall back to a
  // list. (This shape does not recur in the stored reviews; the "Question"
  // label of the second question stays at the end of the first item, and
  // the first "Question" becomes a lone paragraph — verbatim, accepted.)
  expect(listItems(formatReviewBlocks('Question 1: What is ideology? Question 2: What is the Lahore Resolution?'))).toEqual([
    'What is ideology? Question',
    'What is the Lahore Resolution?',
  ]);
  // "Q1: ..." is not a heading — the bare "Q" needs a space ("Q 1: ...")
  // or a dash ("Q1 - ..."). A lone "Q1:" without a section label stays
  // prose (round-1 rule: single markers need a label context); inside a
  // labelled section it is a one-item list.
  expect(formatReviewBlocks('Q1: Fill the comparison table.')).toEqual([
    { kind: 'paragraph', text: 'Q1: Fill the comparison table.' },
  ]);
  expect(formatReviewBlocks('Long Questions: Q1: Fill the comparison table.')).toEqual([
    { kind: 'section', title: 'Long Questions', blocks: [
      { kind: 'list', start: 1, q: true, items: ['Fill the comparison table.'] },
    ] },
  ]);
  expect(formatReviewBlocks('Q 1: Fill the comparison table.')).toEqual([
    { kind: 'heading', text: 'Q 1: Fill the comparison table.' },
  ]);
  expect(formatReviewBlocks('Q1 - Fill the comparison table.')).toEqual([
    { kind: 'heading', text: 'Q1 - Fill the comparison table.' },
  ]);
  // Real recurring shape: mid-line "Short Question 1. ... Long Question
  // 1. ..." — two labelled lists, not headings and not one blob.
  expect(formatReviewBlocks('Mcqs some from files. Short Question 1 Cerci 2 Physical transmission 3 Contact insecticide. Long Question 1 Artificial control of pest 2 Nervous system of insects 3 Types of head of insects.')).toEqual([
    { kind: 'paragraph', text: 'Mcqs some from files.' },
    { kind: 'paragraph', text: 'Short Question' },
    { kind: 'list', start: 1, q: false, items: ['Cerci', 'Physical transmission', 'Contact insecticide.'] },
    { kind: 'paragraph', text: 'Long Question' },
    { kind: 'list', start: 1, q: false, items: ['Artificial control of pest', 'Nervous system of insects', 'Types of head of insects.'] },
  ]);
  // A heading title over 160 chars is not a heading.
  const longTitle = 'Long 1 - ' + 'x'.repeat(161);
  expect(formatReviewBlocks(longTitle)).toEqual([{ kind: 'paragraph', text: longTitle }]);
  // Maths in parens never starts a list: "(1 - lambda)" is an expression.
  expect(formatReviewBlocks('Expanding along the first row:\n(1 - lambda)[(2 - lambda)^2 + 1] = 0')).toEqual([
    { kind: 'paragraph', text: 'Expanding along the first row:\n(1 - lambda)[(2 - lambda)^2 + 1] = 0' },
  ]);
});

// ---------------------------------------------------------------------------
// Round 4 (2026-12-07): R158 (CS507) — period section labels ("Objectives."
// / "Subjective.") and bare "Q." items — plus the mid-sentence runs found
// by the final audit of all 226 stored reviews (R65, R87, R123, R129,
// R163, R178, R187). Exact stored texts, display only. Final audit:
// 118 signalled texts, 117 render structured; the one left as prose is
// R81 (held June 2026 review, "S.Q 1." dotted without a colon — a single
// occurrence) and R206 ("1 short ... 2 short ..." — bare numbers followed
// by the lowercase section word, no marker).
// ---------------------------------------------------------------------------

const R158 = 'Objectives. Mostly from handouts. 1 or 2 conceptual agy the. Subjective. Mostly conceptual questions. Q. List the four types of individual rational decision making model. Q. Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the Q. A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into? Q. A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc';

// Word check for R158: section labels print with a colon in the share
// text ("Objectives:", "Subjective:") and bare "Q." items print as
// "Q1:" — strip those on the formatted side, the period labels and "Q."
// markers on the raw side.
const wordsOfFormattedR158 = (text) => text.split('\n')
  .filter((l) => !/^(Objectives?|Subjective):$/.test(l.trim()))
  .map((l) => l.replace(/^(?:Q\d+:|\d+[.):]|•)\s*/, ''))
  .join(' ').replace(/\s+/g, ' ').trim();
const wordsOfRawR158 = (raw) => raw
  .replace(/Objectives?\./gi, ' ')
  .replace(/Subjective\./gi, ' ')
  .replace(/(?:^|(?<=\s))Q\.\s*/g, ' ')
  .replace(/\s+/g, ' ').trim();

test('R158: period labels become Objectives/Subjective sections, bare "Q." items become a Q-list', () => {
  const blocks = formatReviewBlocks(R158);
  expect(blocks).toEqual([
    { kind: 'section', title: 'Objectives', blocks: [
      { kind: 'paragraph', text: 'Mostly from handouts. 1 or 2 conceptual agy the.' },
    ] },
    { kind: 'section', title: 'Subjective', blocks: [
      { kind: 'paragraph', text: 'Mostly conceptual questions.' },
      { kind: 'list', start: 1, q: true, items: [
        'List the four types of individual rational decision making model.',
        'Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the',
        'A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into?',
        'A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc',
      ] },
    ] },
  ]);
  const text = formatReviewText(R158);
  expect(text).toContain('Objectives:\nMostly from handouts. 1 or 2 conceptual agy the.');
  expect(text).toContain('Subjective:\nMostly conceptual questions.\nQ1: List the four types of individual rational decision making model.\nQ2: Characteristics of structured decision-making. Scenario wale questions sahi yad nahi but kuch ase the\nQ3: A parcel company only counts its delivered parcel and does not care about its customer complains and order delays. what more variables are be looked into?\nQ4: A company has many departments like sales, finance etc which were located in different places and used to communicate through mails then they started communicating digitally using emails and other resources etc');
  expect(wordsOfFormattedR158(text)).toBe(wordsOfRawR158(R158));
});

test('period section labels: "Objectives." / "Subjective." / "MCQs." open sections, prose mentions do not', () => {
  expect(formatReviewBlocks('Objectives. Mostly from handouts. Subjective. Mostly conceptual questions.')).toEqual([
    { kind: 'section', title: 'Objectives', blocks: [{ kind: 'paragraph', text: 'Mostly from handouts.' }] },
    { kind: 'section', title: 'Subjective', blocks: [{ kind: 'paragraph', text: 'Mostly conceptual questions.' }] },
  ]);
  // "Objective:" (colon, singular) still titles "Objective"; "Objectives:" keeps the plural.
  expect(formatReviewBlocks('Objective: From handouts.')[0].title).toBe('Objective');
  expect(formatReviewBlocks('Objectives: From handouts.')[0].title).toBe('Objectives');
  // A bare line "Objectives." is a section too.
  expect(formatReviewBlocks('Objectives.\nMostly from handouts.')[0].title).toBe('Objectives');
  // Mid-sentence "the objective was ..." is prose, not a section.
  expect(formatReviewBlocks('The objective was to learn. Mostly conceptual.')).toEqual([
    { kind: 'paragraph', text: 'The objective was to learn. Mostly conceptual.' },
  ]);
  // "Objective sare ..." (no period) is prose; a trailing "MCQs." with no content after it is prose.
  expect(formatReviewBlocks('Objective sare ki sare handouts se hi thi.')).toEqual([
    { kind: 'paragraph', text: 'Objective sare ki sare handouts se hi thi.' },
  ]);
  expect(formatReviewBlocks('Paper was easy. MCQs.')).toEqual([
    { kind: 'paragraph', text: 'Paper was easy. MCQs.' },
  ]);
});

test('bare "Q." markers form a list; a single "Q." or one after a comma stays prose', () => {
  expect(formatReviewBlocks('Subjective. Q. First question. Q. Second question.')).toEqual([
    { kind: 'section', title: 'Subjective', blocks: [
      { kind: 'list', start: 1, q: true, items: ['First question.', 'Second question.'] },
    ] },
  ]);
  // A single "Q." alone is prose.
  expect(formatReviewBlocks('Q. What is the capital of France?')).toEqual([
    { kind: 'paragraph', text: 'Q. What is the capital of France?' },
  ]);
  // "Q." after a comma does not start a list.
  expect(formatReviewBlocks('The questions, Q. First one Q. Second one, were easy.')).toEqual([
    { kind: 'paragraph', text: 'The questions, Q. First one Q. Second one, were easy.' },
  ]);
  // A trailing Tip after the last Q item is a closing paragraph.
  expect(formatReviewBlocks('Q. First question. Q. Second question. Tip: Prepare from the file.')).toEqual([
    { kind: 'list', start: 1, q: true, items: ['First question.', 'Second question.'] },
    { kind: 'paragraph', text: 'Tip: Prepare from the file.' },
  ]);
});

test('numbered and Q runs starting mid-sentence split when the run is long enough', () => {
  // R123: 8-item run after a title phrase, no terminator before "1.".
  expect(listItems(formatReviewBlocks('CS605 Midterm Paper Review 1. Software Development Loop 2. Problem Identification 3. Solution phases 4. CMM levels'))).toEqual([
    'Software Development Loop', 'Problem Identification', 'Solution phases', 'CMM levels',
  ]);
  // R178: 5-item run after prose, "1." with no space after the dot.
  expect(listItems(formatReviewBlocks("Ppr bht asan thaa 1.Bionic ki abbreviation 2.Primary task of operating system 3. Convert 11000100 into 2's compliment 4. Define cluster computer. 5. ASCII code represent only ...... Characters"))).toEqual([
    'Bionic ki abbreviation', 'Primary task of operating system', "Convert 11000100 into 2's compliment", 'Define cluster computer.', 'ASCII code represent only ...... Characters',
  ]);
  // R129: Q-run after "jo list ma ha" (no terminator).
  expect(listItems(formatReviewBlocks('jo list ma ha Q1: First Q2: Second Q3: Third'))).toEqual(['First', 'Second', 'Third']);
  // R163: "1. 2 features ..." — the first item starts with a count, so
  // all four items split (round 3 left this as prose).
  expect(listItems(formatReviewBlocks("Subjective part also very easy 1. 2 features of primary affixes 2. Who do children overextended the word 3. Prefix bnany thy word diya howa tha 're' 4. Compound word ki categories thi Overall paper so easy"))).toEqual([
    '2 features of primary affixes', 'Who do children overextended the word', "Prefix bnany thy word diya howa tha 're'", 'Compound word ki categories thi Overall paper so easy',
  ]);
  // R206 stays prose: "1 short" is a bare number followed by the
  // lowercase section word, not a marker.
  expect(formatReviewBlocks('Subjective part easy thaa 1 short Mai function table of half adder 2 short k map 3 short binary dii hui thii hexadecimal Mai convert krna thaa.')).toEqual([
    { kind: 'paragraph', text: 'Subjective part easy thaa 1 short Mai function table of half adder 2 short k map 3 short binary dii hui thii hexadecimal Mai convert krna thaa.' },
  ]);
});

test('"Q 2" (space after Q) joins a Q-run, and a bare number reference never breaks it', () => {
  // R87: "Q 2" / "Q 3" are the same markers as "Q2:" / "Q3:".
  expect(formatReviewBlocks('Short Qs Q1: If we want to delete a lead node Q 2 call by reference program ki output likhni thi Q 3 Array using linked list')).toEqual([
    { kind: 'paragraph', text: 'Short Qs' },
    { kind: 'list', start: 1, q: true, items: [
      'If we want to delete a lead node',
      'call by reference program ki output likhni thi',
      'Array using linked list',
    ] },
  ]);
  // R187: the "1" in "Volume of box 1" is a number reference, not an
  // item — the Long Q1/Q2/Q3 run stays whole.
  expect(formatReviewBlocks('Long Q1: Output (length*height*width Volume of box 1 Volume of box 2 Is thara k program tha) Q2: identify Attributes and Functions Q3: Draw Fish Diagram')).toEqual([
    { kind: 'paragraph', text: 'Long' },
    { kind: 'list', start: 1, q: true, items: [
      'Output (length*height*width Volume of box 1 Volume of box 2 Is thara k program tha)',
      'identify Attributes and Functions',
      'Draw Fish Diagram',
    ] },
  ]);
});

test('a weak bare marker after a label word ("Long Question 1 ...") starts a new list', () => {
  // Back-to-back bare lists: the second list's "1" is a new list start,
  // not a number reference to drop.
  expect(formatReviewBlocks('Mcqs some from files. Short Question 1 Cerci 2 Physical transmission 3 Contact insecticide. Long Question 1 Artificial control of pest 2 Nervous system of insects 3 Types of head of insects.')).toEqual([
    { kind: 'paragraph', text: 'Mcqs some from files.' },
    { kind: 'paragraph', text: 'Short Question' },
    { kind: 'list', start: 1, q: false, items: ['Cerci', 'Physical transmission', 'Contact insecticide.'] },
    { kind: 'paragraph', text: 'Long Question' },
    { kind: 'list', start: 1, q: false, items: ['Artificial control of pest', 'Nervous system of insects', 'Types of head of insects.'] },
  ]);
});

test('a "." item may start with a count ("3. 5 C"), but a decimal never splits', () => {
  expect(listItems(formatReviewBlocks('Subjective mein 1. Fill in the blanks 2. Persuade or informative speaking 3. 5 C likhne the'))).toEqual([
    'Fill in the blanks', 'Persuade or informative speaking', '5 C likhne the',
  ]);
  expect(formatReviewBlocks('The value was 3.5 and 2.75 percent.')).toEqual([
    { kind: 'paragraph', text: 'The value was 3.5 and 2.75 percent.' },
  ]);
  expect(formatReviewBlocks('Paper started at 1: 2026 results were out.')).toEqual([
    { kind: 'paragraph', text: 'Paper started at 1: 2026 results were out.' },
  ]);
});

// Round 5 (Boss order "1600 plus hn SB kro", 2026-12-08): the full audit of
// all 1,641 live reviews found real formatter gaps in 8 shapes (G1-G8) —
// the other raw rows are prose by design. Each shape gets a fixture below
// using the audit's verbatim stored texts (~/workspace/paper-audit/).

test('G1: "Question no N:" markers become bold headings, restarting per section', () => {
  const cs304 = `80% mcqs from files mostly mcqs from lecture no 5 and 6
Short question no 1 : coding setter aur getter function
Short Question no 2: Which type of  relation between class A and class B
Long question no 1: draw class shapes with generalized
Long question no 2: write code`;
  expect(formatReviewBlocks(cs304)).toEqual([
    { kind: 'paragraph', text: '80% mcqs from files mostly mcqs from lecture no 5 and 6' },
    { kind: 'heading', text: 'Short question no 1 : coding setter aur getter function' },
    { kind: 'heading', text: 'Short Question no 2: Which type of  relation between class A and class B' },
    { kind: 'heading', text: 'Long question no 1: draw class shapes with generalized' },
    { kind: 'heading', text: 'Long question no 2: write code' },
  ]);
  // Bare "Q no N:" / "Long Q NO N:" variants (ENG201, 2026-06-04).
  const eng201 = 'Long Q NO 1: first long\nLong Q NO 2: second long\nQ no 2: second short';
  const engBlocks = formatReviewBlocks(eng201);
  expect(engBlocks.map((b) => b.kind)).toEqual(['heading', 'heading', 'heading']);
  expect(engBlocks.map((b) => b.text)).toEqual([
    'Long Q NO 1: first long', 'Long Q NO 2: second long', 'Q no 2: second short',
  ]);
});

test('G2: digit-start items (ranges, percentages, "Q1:" inside) still form a run', () => {
  expect(formatReviewBlocks('1. Only 5–6 MCQs came from MS Word and Excel.\n2. 5–7 MCQs were to-the-point from handouts.\n3. Rest of the paper was conceptual.')).toEqual([
    { kind: 'list', start: 1, q: false, items: [
      'Only 5–6 MCQs came from MS Word and Excel.',
      '5–7 MCQs were to-the-point from handouts.',
      'Rest of the paper was conceptual.',
    ] },
  ]);
  expect(formatReviewBlocks('1. 100% conceptual paper; no MCQ from any file; mostly situational questions.\n2. Topics: goals theory, functional operations, Maslow hierarchy, MBO, SWOT, star/cash cow/question mark/dog, transactional leader, transformational leadership, visionary, realistic.')).toEqual([
    { kind: 'list', start: 1, q: false, items: [
      '100% conceptual paper; no MCQ from any file; mostly situational questions.',
      'Topics: goals theory, functional operations, Maslow hierarchy, MBO, SWOT, star/cash cow/question mark/dog, transactional leader, transformational leadership, visionary, realistic.',
    ] },
  ]);
  // "1. Q1: ..." must not duplicate the Q1: prefix (MGT501, 2025-12-13).
  const mgt501 = formatReviewBlocks('1. Q1: How does identification information in job description ensure equal employment opportunities (EEO)?\n2. Q2: Why do organizations choose to downsize employees?\n3. Q3: Important mission statement for strategic HRM?\n4. Q4: Explain briefly Hawthorne study?\n5. MCQs were easy.');
  expect(mgt501).toEqual([
    { kind: 'list', start: 1, q: false, items: [
      'Q1: How does identification information in job description ensure equal employment opportunities (EEO)?',
      'Q2: Why do organizations choose to downsize employees?',
      'Q3: Important mission statement for strategic HRM?',
      'Q4: Explain briefly Hawthorne study?',
      'MCQs were easy.',
    ] },
  ]);
  expect(formatReviewText('1. Q1: First?\n2. Q2: Second?')).toBe('1. Q1: First?\n2. Q2: Second?');
});

test('G3: "N-Title" dash runs without spaces become numbered lists, restarting', () => {
  const eco302 = `1-Normative
2-Positive
3-PCC
4-Inferior good slope
5-Budget Line slope
6-Quantity Supplied 
7-Capitalism 
8-Capitalism
9-Socialism
10-MRS
11-Utility
12- iso-cost
13-iso-quant
14-law of demand 
1-Define Market curve (3 marks)
2-difference b/w cross elasticity and Income elasticity (3 marks)
1-Arc elasticity calculation (5 marks)
2-Income effect (5 marks)`;
  expect(formatReviewBlocks(eco302)).toEqual([
    { kind: 'list', start: 1, q: false, items: [
      'Normative', 'Positive', 'PCC', 'Inferior good slope', 'Budget Line slope',
      'Quantity Supplied', 'Capitalism', 'Capitalism', 'Socialism', 'MRS',
      'Utility', 'iso-cost', 'iso-quant', 'law of demand',
    ] },
    { kind: 'list', start: 1, q: false, items: [
      'Define Market curve (3 marks)',
      'difference b/w cross elasticity and Income elasticity (3 marks)',
    ] },
    { kind: 'list', start: 1, q: false, items: [
      'Arc elasticity calculation (5 marks)', 'Income effect (5 marks)',
    ] },
  ]);
  expect(formatReviewBlocks(`1-Graham bell, telephone's drawbacks 
2-Cultural effect in communication 
3- Lasswell model 5 stages
4-Polarization (scenario based)`)).toEqual([
    { kind: 'list', start: 1, q: false, items: [
      "Graham bell, telephone's drawbacks",
      'Cultural effect in communication',
      'Lasswell model 5 stages',
      'Polarization (scenario based)',
    ] },
  ]);
  // A single "N-Title" line stays prose; a dash in the middle of a
  // sentence is not a marker.
  expect(formatReviewBlocks('1-Define Market curve (3 marks)')).toEqual([
    { kind: 'paragraph', text: '1-Define Market curve (3 marks)' },
  ]);
});

test('G4: "QN." markers + "SECTION A:" + code fences format around the code', () => {
  const paper = `SECTION A: MULTIPLE CHOICE QUESTIONS (14 Marks)
Choose the correct option. Each question carries 1 mark.
Q1. Which operator is used to get the address of a variable?
· A) * · B) & · C) && · D) || Answer: B
Q2. In a flowchart, which symbol represents a process?
· A) Oval · B) Diamond · C) Rectangle · D) Parallelogram Answer: C
Q3. What is the output of the following code?
\`\`\`cpp
char str[] = "welcome";
cout << strchr(str, 'c');
\`\`\`
· A) welcome · B) come · C) wel · D) c Answer: B
Q4. What is a logical error in a program?
· A) Program does not compile · B) Program crashes during execution · C) Program runs but produces wrong output · D) Missing semicolon Answer: C
Q5. In a for loop, which part is executed first?
· A) Condition · B) Increment · C) Initialization · D) Loop body Answer: C`;
  expect(formatReviewBlocks(paper)).toEqual([
    { kind: 'heading', text: 'SECTION A: MULTIPLE CHOICE QUESTIONS (14 Marks)' },
    { kind: 'paragraph', text: 'Choose the correct option. Each question carries 1 mark.' },
    { kind: 'list', start: 1, q: true, items: [
      'Which operator is used to get the address of a variable? · A) * · B) & · C) && · D) || Answer: B',
      'In a flowchart, which symbol represents a process? · A) Oval · B) Diamond · C) Rectangle · D) Parallelogram Answer: C',
      'What is the output of the following code?',
    ] },
    { kind: 'paragraph', text: 'char str[] = "welcome";\ncout << strchr(str, \'c\');' },
    { kind: 'paragraph', text: '· A) welcome · B) come · C) wel · D) c Answer: B' },
    { kind: 'list', start: 4, q: true, items: [
      'What is a logical error in a program? · A) Program does not compile · B) Program crashes during execution · C) Program runs but produces wrong output · D) Missing semicolon Answer: C',
      'In a for loop, which part is executed first? · A) Condition · B) Increment · C) Initialization · D) Loop body Answer: C',
    ] },
  ]);
});

test('G5: "•" bullet runs become real bullets, with or without a space', () => {
  const cs101 = `• Which Boolean operation produces the output as 1 when both inputs are 1?
• 0011 + 0010 = ?
• If you want to search for an exact phrase on Google, then enclose it in?
Overall paper easy tha, handouts se hi aaya tha.`;
  expect(formatReviewBlocks(cs101)).toEqual([
    { kind: 'bullets', items: [
      'Which Boolean operation produces the output as 1 when both inputs are 1?',
      '0011 + 0010 = ?',
      'If you want to search for an exact phrase on Google, then enclose it in?',
    ] },
    { kind: 'paragraph', text: 'Overall paper easy tha, handouts se hi aaya tha.' },
  ]);
  const eng101 = `•Skinning aur Scamming ka difference yaad rkhein 2 Mcqs is mein sy thy
•Relation between reading speed and reading comprehension
•Comparative aur superlative degree ko aik Baar bss dekh Lena
•Present participle aur past participle yeh bhi smjh Lena 2 Mcqs isky thy
•4 Mcqs facts and opinions ky ay thy
•Easy paper tha Jo Vu toolkit KY Mcqs Hein woh parh Lena in mein sy bhi Aya tha`;
  expect(formatReviewBlocks(eng101)).toEqual([
    { kind: 'bullets', items: [
      'Skinning aur Scamming ka difference yaad rkhein 2 Mcqs is mein sy thy',
      'Relation between reading speed and reading comprehension',
      'Comparative aur superlative degree ko aik Baar bss dekh Lena',
      'Present participle aur past participle yeh bhi smjh Lena 2 Mcqs isky thy',
      '4 Mcqs facts and opinions ky ay thy',
      'Easy paper tha Jo Vu toolkit KY Mcqs Hein woh parh Lena in mein sy bhi Aya tha',
    ] },
  ]);
  // A single "•" line stays prose.
  expect(formatReviewBlocks('• One bullet only, no run.')).toEqual([
    { kind: 'paragraph', text: '• One bullet only, no run.' },
  ]);
});

test('G6: "N._" markers + "*Short question*" / "*Detailed question*" labels', () => {
  const bio503 = `*bio503*  *time:5:45pm*
Date: June 1,2026
*Short question*
1._How biophysics is essential to progress in biology?_
2._Adp+pi=?_ 
*Detailed question*
3. _D/f b/w renewable and nonrenewable energy?_
4. _What is quasi-state equilibrium?_
Mcqs from handouts.
_Kashuf naqvi_✨`;
  expect(formatReviewBlocks(bio503)).toEqual([
    { kind: 'paragraph', text: '*bio503*  *time:5:45pm*\nDate: June 1,2026' },
    { kind: 'section', title: 'Short Questions', blocks: [
      { kind: 'list', start: 1, q: false, items: [
        'How biophysics is essential to progress in biology?',
        'Adp+pi=?',
      ] },
    ] },
    { kind: 'section', title: 'Long Questions', blocks: [
      { kind: 'list', start: 3, q: false, items: [
        'D/f b/w renewable and nonrenewable energy?',
        'What is quasi-state equilibrium?',
      ] },
      { kind: 'paragraph', text: 'Mcqs from handouts.\n_Kashuf naqvi_✨' },
    ] },
  ]);
});

test('G7: bare "1." on its own line + "3 ." spaced period still form a run', () => {
  const mth202 = `Mcqs were very easy basic mcqs 
3 to 4 mcqs Conjunction, disjunction and also the laws 
Union and intersection sa related mcqs .. mean KY buht easy paper tha 
Question:
1.
A-B solve kry
A intersection B 
2. ~p implies q
    P ^ q find the truth value  if p and q both are false 
3 . Transitive, reflexive and anti symmetric property sa related questions tha ( phi) ko prove krna tha ..
AK question yad nhi muja .. paper buht easy tha 💫💫`;
  const blocks = formatReviewBlocks(mth202);
  expect(blocks).toHaveLength(3);
  expect(blocks[0].kind).toBe('paragraph');
  expect(blocks[0].text.endsWith('Question:')).toBe(true);
  expect(blocks[1]).toEqual({ kind: 'list', start: 1, q: false, items: [
    'A-B solve kry A intersection B',
    '~p implies q P ^ q find the truth value if p and q both are false',
    'Transitive, reflexive and anti symmetric property sa related questions tha ( phi) ko prove krna tha ..',
  ] });
  expect(blocks[2]).toEqual({ kind: 'paragraph', text: 'AK question yad nhi muja .. paper buht easy tha 💫💫' });
});

test('G8: markdown-bold "**Short Questions:**" + "* " bullets + code fences', () => {
  const cs201 = `AOA Everyone,

Aaj ka paper overall easy tha. MCQs zyada tar handouts se the aur 2-3 conceptual MCQs bhi aaye the.

Yaad rehne wale MCQs:
* TWAIN ki full form wala MCQ.
* Ek MCQ mein code diya hua tha aur uski output poochi gayi thi.

**Short Questions:**
1. C/C++ ka program likhna tha jisme 10 integers ka array banana tha aur array mein se jo numbers 50 se bade aur 80 se chhote hon unhein screen par print karna tha.
2. Ek code diya hua tha aur uski output batani thi:

\`\`\`cpp
int main() {
    int num = 0;
    while(num <= 3) {
        if(num % 3 == 0)
            cout << num * 3;
        num++;
    }
    return 0;
}
\`\`\`

**Long Questions:**
1. Compiler aur Interpreter mein differences likhne thay.
2. Ek aur code diya hua tha aur uski output batani thi (mere khayal mein output 0 thi).

Best of Luck Everyone! 🤞`;
  expect(formatReviewBlocks(cs201)).toEqual([
    { kind: 'paragraph', text: 'AOA Everyone,' },
    { kind: 'paragraph', text: 'Aaj ka paper overall easy tha. MCQs zyada tar handouts se the aur 2-3 conceptual MCQs bhi aaye the.' },
    { kind: 'paragraph', text: 'Yaad rehne wale MCQs:' },
    { kind: 'bullets', items: [
      'TWAIN ki full form wala MCQ.',
      'Ek MCQ mein code diya hua tha aur uski output poochi gayi thi.',
    ] },
    { kind: 'section', title: 'Short Questions', blocks: [
      { kind: 'list', start: 1, q: false, items: [
        'C/C++ ka program likhna tha jisme 10 integers ka array banana tha aur array mein se jo numbers 50 se bade aur 80 se chhote hon unhein screen par print karna tha.',
        'Ek code diya hua tha aur uski output batani thi:',
      ] },
    ] },
    { kind: 'paragraph', text: 'int main() {\n    int num = 0;\n    while(num <= 3) {\n        if(num % 3 == 0)\n            cout << num * 3;\n        num++;\n    }\n    return 0;\n}' },
    { kind: 'section', title: 'Long Questions', blocks: [
      { kind: 'list', start: 1, q: false, items: [
        'Compiler aur Interpreter mein differences likhne thay.',
        'Ek aur code diya hua tha aur uski output batani thi (mere khayal mein output 0 thi).',
      ] },
      { kind: 'paragraph', text: 'Best of Luck Everyone! 🤞' },
    ] },
  ]);
});
