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
  const code = '```\n1. a\n2. b\n```';
  expect(formatReviewBlocks(code)).toEqual([{ kind: 'paragraph', text: code }]);
  expect(formatReviewText(code)).toBe(code);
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
