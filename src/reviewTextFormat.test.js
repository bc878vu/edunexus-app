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
