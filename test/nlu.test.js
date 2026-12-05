/* test/nlu.test.js – The patient says it many ways; the app must hear the
   same thing. Run: npm test   (node --check on every script + these tests) */
const test = require('node:test');
const assert = require('node:assert/strict');
const { classify, parseMinutes, minutesOrDefault, formatCountdown, isGarbage } = require('../nlu.js');

// [what the patient says, what the app must understand]
// 'taken' = family portal updates. 'no'/'later' = ask again, NO family update.
const cases = [
  // --- TAKEN: the core replies (v1.3 failed most of these) ---
  ['le li', 'taken'],
  ['ले ली', 'taken'],
  ['हाँ, ले ली है', 'taken'],
  ['haan, le li', 'taken'],
  ['le liya hai', 'taken'],
  ['le liya hoon', 'taken'],
  ['le li hai', 'taken'],
  ['haan, kha liya hoon', 'taken'],
  ['kha liya hoon', 'taken'],
  ['kha liya', 'taken'],
  ['kha liya hai', 'taken'],
  ['kha li hai', 'taken'],
  ['BP ki dawa kha li', 'taken'],
  ['sugar ki dawai le li', 'taken'],
  ['dawai le li', 'taken'],
  ['dawa li', 'taken'],
  ['maine dawai li', 'taken'],
  ['pi li', 'taken'],
  ['पी ली', 'taken'],
  ['kha chuka', 'taken'],
  ['kha chuki', 'taken'],
  ['le chuka', 'taken'],
  ['kar li', 'taken'],
  ['ho gaya', 'taken'],
  ['हो गया', 'taken'],
  ['khai', 'taken'],
  ['खाई', 'taken'],
  ['kha liya hoon', 'taken'],
  ['yes, taken', 'taken'],
  ['haan', 'taken'],
  ['हाँ', 'taken'],
  ['han', 'taken'],
  ['haa', 'taken'],
  ['haan ji', 'taken'],
  ['ji haan', 'taken'],
  ['ji', 'taken'],
  ['yes', 'taken'],
  ['li hai', 'taken'],
  ['le li hoon', 'taken'],
  // Taken even when a time word is mentioned (v1.3 said LATER – wrong)
  ['haan, kha li, 10 minute pehle', 'taken'],
  ['kha li 10 minute pehle', 'taken'],
  ['haan kha li, aadhe ghante pehle', 'taken'],
  ['abhi kha li', 'taken'],
  // --- NO: not taken yet – ask again in 10 min, family NOT updated ---
  ['nahi li', 'no'],
  ['nahi, abhi nahi khaayi hai', 'no'],
  ['nahi', 'no'],
  ['नहीं', 'no'],
  ['नहीं, अभी नहीं खाई है', 'no'],
  ['नही', 'no'],
  ['nhi', 'no'],
  ['nai', 'no'],
  ['nahin', 'no'],
  ['abhi nahi li', 'no'],
  ['abhi tak nahi li', 'no'],
  ['nahi khai', 'no'],
  ['nahi kha li', 'no'],
  ['bhool gaya', 'no'],
  ['bhool gayi', 'no'],
  ['no', 'no'],
  ['not yet', 'no'],
  ['na', 'no'],
  ['nahi, kha li nahi', 'no'],
  // Negation beats a taken word in the same sentence
  ['nahi, maine kha li nahi hai', 'no'],
  // --- LATER: will take after some time – wait that long, family NOT updated ---
  ['baad mein', 'later'],
  ['बाद में', 'later'],
  ['10 minute baad', 'later'],
  ['5 minute baad', 'later'],
  ['7 minute baad', 'later'],
  ['thoda ruk', 'later'],
  ['thodi der baad', 'later'],
  ['थोड़ी देर में', 'later'],
  ['baad mein lunga', 'later'],
  ['le lunga', 'later'],
  ['kha lungi', 'later'],
  ['दस मिनट बाद', 'later'],
  ['aadha ghanta baad', 'later'],
  ['आधे घंटे बाद', 'later'],
  ['nahi, baad mein khaungi', 'later'],
  ['nahi, 10 minute baad', 'later'],
  ['phir yaad dilana', 'later'],
  // --- PURPOSE / STATUS questions: answer, then ask the dose question again ---
  ['ye goli kis liye hai', 'purpose'],
  ['is dawai ka kya kaam hai', 'purpose'],
  ['sugar ki dawai kab leni hai', 'purpose'],
  ['dawai kaise leni hai', 'purpose'],
  ['kya maine BP ki dawai khai', 'status'],
  ['kya maine dawai li', 'status'],
  ['kya maine BP ki dawai kha li', 'status'],
  // --- EMERGENCY ---
  ['seene mein dard hai', 'emergency'],
  ['chakkar aa raha hai', 'emergency'],
  ['mere ko chakkar aa raha hai', 'emergency'],
  ['meri tabiyat kharab lag rahi hai', 'emergency'],
  ['mujhe chakkar aa raha hai, meri tabiyat kharab lag rahi hai', 'emergency'],
  ['saans nahi aa rahi', 'emergency'],
  ['chest pain', 'emergency'],
  // --- UNCLEAR: food is not medicine; noise is not an answer ---
  ['khana kha liya', 'unclear'],
  ['nashta kar liya', 'unclear'],
  ['comma 15', 'unclear'],
  ['the', 'unclear'],
  ['namaste', 'unclear'],
  ['', 'unclear'],
  ['15', 'unclear'],
  ['hmm', 'unclear'],
  // But medicine + food together is still a taken answer
  ['BP ki dawa kha li, khana bhi kha liya', 'taken'],
];

test('classify: every spec phrase lands on the right action', () => {
  let failed = [];
  for (const [said, want] of cases) {
    const got = classify(said);
    if (got !== want) failed.push(`"${said}" -> ${got} (want ${want})`);
  }
  assert.deepEqual(failed, [], `\n${failed.join('\n')}`);
  assert.equal(cases.length, 103, 'keep the case count honest');
});

test('parseMinutes', () => {
  const mins = [
    ['5 minute baad', 5], ['10 minute baad', 10], ['15 minute baad', 15],
    ['20 minute baad', 20], ['30 minute baad', 30],
    ['2 minute baad', 5], ['12 minute baad', 10], ['25 minute baad', 20],
    ['paanch minute baad', 5], ['dus minute baad', 10], ['bees minute baad', 20],
    ['पाँच मिनट बाद', 5], ['तीन मिनट बाद', 5], ['बारह मिनट बाद', 10],
    ['aadha ghanta', 30], ['आधे घंटे बाद', 30], ['ek ghanta baad', 30],
    ['baad mein', null], ['', null], ['hello', null],
  ];
  for (const [said, want] of mins) assert.equal(parseMinutes(said), want, `"${said}"`);
  assert.equal(minutesOrDefault('baad mein'), 10);
  assert.equal(minutesOrDefault(''), 10);
  assert.equal(minutesOrDefault('aadha ghanta'), 30);
});

test('formatCountdown', () => {
  assert.equal(formatCountdown(600000), '10:00');
  assert.equal(formatCountdown(599000), '09:59');
  assert.equal(formatCountdown(0), '00:00');
});

test('isGarbage', () => {
  assert.equal(isGarbage(['comma', '15']), true);
  assert.equal(isGarbage(['the']), true);
  assert.equal(isGarbage(['le', 'li']), false);
  assert.equal(isGarbage(['nahi']), false);
  assert.equal(isGarbage([]), true);
});
