/* nlu.js – Understands what an elderly patient says, in Hindi (Devanagari
   or Roman) or English. Small, fast, no server, no key.
   Rules first; anything unclear is asked again instead of guessed –
   a wrong dose record is worse than a retry.
   Loaded as a plain <script> before app.js, and testable in Node:
   `node test/nlu.test.js`. No DOM, no network. */
(function (root) {
  function normalize(s) {
    return String(s || '').normalize('NFD')
      .replace(/़/g, '')
      .replace(/ँ/g, 'ं')
      .normalize('NFC').toLowerCase()
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
      .replace(/[।,!?;"'-]|\.(?!\d)/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  // Word-boundary match: ' li ' never matches inside another word.
  function has(text, phrases) {
    return phrases.some((p) => (' ' + text + ' ').includes(' ' + normalize(p) + ' '));
  }

  var MEDICINE_WORDS = ['दवा', 'दवाई', 'गोली', 'dawa', 'dawai', 'goli', 'tablet', 'medicine'];
  var MEDICINE_NAMES = ['बीपी', 'bp', 'ब्लड प्रेशर', 'शुगर', 'sugar', 'डायबिटीज', 'थायराइड', 'thyroid', 'दिल', 'heart'];

  var EMERGENCY = [
    'सीने में दर्द', 'छाती में दर्द', 'seene mein dard', 'chest pain',
    'चक्कर', 'chakkar', 'dizzy', 'सांस', 'saans', 'बेहोश', 'behoosh',
    'घबराहट', 'ghabrahat', 'उल्टी', 'ulti', 'तबीयत खराब', 'tabiyat kharab',
  ];
  // "Ye goli kis liye hai?" – the patient asks what the tablet is for.
  var PURPOSE = [
    'किस लिए', 'kis liye', 'किसलिए', 'kisliye', 'क्या काम', 'kya kaam',
    'कब लेनी', 'kab leni', 'कैसे लेनी', 'kaise leni', 'कब खानी', 'kab khani',
    'क्यों लेनी', 'kyon leni', 'why',
  ];
  // "Kya maine BP ki dawai kha li?" – asks what is recorded, not a new reply.
  var STATUS_Q = ['क्या मैंने', 'kya maine', 'did i', 'kya main ne', 'क्या मैं ने'];
  // Full phrases only – a bare "minute" must NOT hijack a taken answer
  // ("haan, kha li, 10 minute pehle" is TAKEN, not LATER).
  var LATER = [
    'बाद में', 'baad mein', 'baad me', 'थोड़ी देर', 'thodi der',
    'थोड़ी देर में', 'thodi der mein', 'थोड़ी देर बाद', 'thodi der baad',
    'थोड़ा रुक', 'thoda ruk', 'रुक के', 'ruk ke', 'थोड़ा बाद', 'thoda baad',
    'minute baad', 'मिनट बाद', 'घंटे बाद', 'ghante baad',
    'ले लूंगा', 'ले लूंगी', 'खा लूंगा', 'खा लूंगी',
    'le lunga', 'le lungi', 'kha lunga', 'kha lungi', 'lunga', 'lungi',
    'लूंगा', 'लूंगी', 'खाऊंगा', 'खाऊंगी',
    'आधा घंटा बाद', 'aadha ghanta baad', 'आधे घंटे बाद', 'aadhe ghante baad',
    'फिर याद दिलाना', 'phir yaad dilana', 'baad mein lunga', 'baad mein lungi',
  ];
  // Negation wins over a taken word: "nahi kha li" means NOT taken.
  var NO = [
    'नहीं', 'नही', 'nahi', 'nahin', 'nhi', 'nai', 'nahee', 'nah',
    'नहीं ली', 'नहीं खाई', 'नहीं खायी', 'नहीं खा ली', 'नहीं ले ली',
    'nahi li', 'nahi khayi', 'nahi khaayi', 'nahi khai', 'nahi kha li',
    'अभी नहीं', 'abhi nahi', 'अभी तक नहीं', 'abhi tak nahi',
    'not yet', 'no', 'nope', 'भूल', 'bhool',
  ];
  var TAKEN = [
    'ले ली', 'le li', 'ले लिया', 'le liya', 'खा ली', 'kha li', 'खा लिया', 'kha liya',
    'खा लियो', 'kha liyo', 'हो गया', 'ho gaya', 'हो गयी', 'ho gayi',
    'खाई', 'khai', 'खायी', 'khayi', 'खाया', 'khaya',
    'खा चुका', 'kha chuka', 'खा चुकी', 'kha chuki', 'ले चुका', 'le chuka', 'ले चुकी', 'le chuki',
    'ले ली है', 'le li hai', 'खा ली है', 'kha li hai',
    'ले लिया है', 'le liya hai', 'खा लिया है', 'kha liya hai',
    'खा लिया हूँ', 'kha liya hoon', 'ले लिया हूँ', 'le liya hoon',
    'खा ली हूँ', 'kha li hoon', 'ले ली हूँ', 'le li hoon',
    'ली है', 'li hai', 'लिया है', 'liya hai',
    'पी ली', 'pi li', 'pee li', 'पी लिया', 'pi liya',
    'कर ली', 'kar li', 'कर लिया', 'kar liya',
    'दवा ली', 'dawa li', 'दवाई ली', 'dawai li', 'दवा खा ली', 'dawa kha li',
    'taken', 'has taken',
  ];
  // In this yes/no question ("kya aapne dawa le li hai?") a bare "haan" is TAKEN.
  var YES = ['हाँ', 'हां', 'हा', 'haan', 'han', 'haa', 'ha', 'yes', 'जी', 'ji', 'सही है', 'sahi hai', 'बिल्कुल', 'bilkul'];
  var FOOD = ['खाना', 'नाश्ता', 'भोजन', 'khana', 'khaana', 'nashta'];

  // Words that mean "I did not understand" – never a dose reply.
  var GARBAGE = {
    comma: 1, the: 1, um: 1, er: 1, hmm: 1, uh: 1, noise: 1,
    background: 1, tv: 1, sound: 1,
  };

  function isGarbage(words) {
    var list = (Array.isArray(words) ? words.join(' ') : String(words || '')).toLowerCase().split(/\s+/).filter(Boolean);
    if (list.length === 0) return true;
    return list.every(function (w) { return GARBAGE[w] || /^\d+$/.test(w); });
  }

  function classify(raw) {
    var text = normalize(raw);
    if (!text || isGarbage(text.split(' '))) return 'unclear';
    if (has(text, EMERGENCY)) return 'emergency';
    var aboutMedicine = MEDICINE_WORDS.some(function (w) { return has(text, [w]); }) ||
      MEDICINE_NAMES.some(function (w) { return has(text, [w]); });
    if (has(text, STATUS_Q)) return 'status';
    if (has(text, PURPOSE)) return 'purpose';
    if (has(text, LATER)) return 'later';
    if (has(text, NO) || text === 'na' || text === 'naa' || text === 'न') return 'no';
    // "khana kha liya" is food, not medicine – but only when no medicine
    // word is present ("BP ki dawa kha li" is still TAKEN).
    if (has(text, FOOD) && !aboutMedicine) return 'unclear';
    if (has(text, TAKEN)) return 'taken';
    if (has(text, YES)) return 'taken';
    return 'unclear';
  }

  // "10 minute baad" / "पाँच मिनट बाद" / "aadha ghanta" → minutes (5/10/15/20/30).
  // No number said → null, and the caller uses the 10-minute default.
  function parseMinutes(heard) {
    var text = normalize(heard);
    if (/aadh[ae]\s+ghant[ae]|आधा\s*घंटा|आधे\s*घंटे/.test(text)) return 30;
    if (/ek\s+ghanta|एक\s*घंटा|one\s+hour/.test(text)) return 30;
    var m = text.match(/(\d+)\s*(minute|min|मिनट)/);
    var allowed = [5, 10, 15, 20, 30];
    var snap = function (n) {
      return allowed.reduce(function (best, v) {
        return Math.abs(v - n) < Math.abs(best - n) ? v : best;
      }, 10);
    };
    if (m) return snap(Number(m[1]));
    var words = {
      ek: 1, 'एक': 1, do: 2, 'दो': 2, teen: 3, 'तीन': 3, chaar: 4, 'चार': 4,
      paanch: 5, panch: 5, 'पाँच': 5, 'पांच': 5, chhah: 6, 'छह': 6, saat: 7, 'सात': 7,
      aath: 8, 'आठ': 8, nau: 9, 'नौ': 9, dus: 10, das: 10, 'दस': 10,
      gyarah: 11, 'ग्यारह': 11, barah: 12, 'बारह': 12, pandrah: 15, 'पंद्रह': 15,
      bees: 20, 'बीस': 20, tees: 30, 'तीस': 30,
    };
    for (var w in words) {
      if (text.indexOf(w) !== -1) return snap(words[w]);
    }
    return null;
  }

  function minutesOrDefault(heard) {
    return parseMinutes(heard) || 10;
  }

  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var mm = String(Math.floor(total / 60)).padStart(2, '0');
    var ss = String(total % 60).padStart(2, '0');
    return mm + ':' + ss;
  }

  var api = {
    normalize: normalize, has: has, isGarbage: isGarbage,
    classify: classify, parseMinutes: parseMinutes,
    minutesOrDefault: minutesOrDefault, formatCountdown: formatCountdown,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DawaiNLU = api;
})(typeof window !== 'undefined' ? window : globalThis);
