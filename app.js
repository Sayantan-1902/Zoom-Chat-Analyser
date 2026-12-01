/*! Zoom Chat Analyser — app.js
 * Browser-only analysis of Zoom "Save Chat" .txt files.
 * No chat data ever leaves the browser: there are no network calls in this file,
 * and index.html sets a Content-Security-Policy with connect-src 'none'.
 * Chat content is never written to localStorage (only settings are).
 */
(function (root) {
  'use strict';

  const VERSION = '1.0.0';
  const TOOL_NAME = 'Zoom Chat Analyser';

  /* =====================================================================
   * 1. Constants and defaults
   * ===================================================================== */

  const OTHER = 'Other / Uncategorised';
  const NQ = {
    greeting: 'Greeting',
    thanks: 'Thanks / appreciation',
    ack: 'Acknowledgement',
    engagement: 'Engagement reply',
    emoji: 'Emoji / symbols only',
    reaction: 'Reaction',
    repeat: 'Repeat (collapsed)',
    other: 'Other statement',
  };
  const NQ_ORDER = [NQ.greeting, NQ.thanks, NQ.ack, NQ.engagement, NQ.emoji, NQ.reaction, NQ.repeat, NQ.other];

  const BURST_MIN_CUSTOMERS = 5;    // same short text from >= 5 different customers ...
  const BURST_WINDOW_SEC = 180;     // ... within +/- 3 minutes = an engagement reply (e.g. "type YES")
  const MIDNIGHT_JUMP_SEC = 6 * 3600;

  const DEFAULT_QUESTION_WORDS = [
    'what', 'how', 'when', 'where', 'why', 'which', 'who', 'whom', 'whose',
    'can', 'could', 'will', 'would', 'should', 'is', 'are', 'do', 'does',
    'kya', 'kab', 'kaise', 'kese', 'kitna', 'kitne', 'kitni', 'kahan', 'kaha', 'kyun', 'kyu', 'kaun', 'kon',
    'ki', 'kobe', 'kivabe', 'keno', 'koto', 'kothay',
  ];

  const DEFAULT_CATEGORIES = [
    { name: 'Refund / Cancellation', keywords: ['refund', 'refunds', 'refundable', 'cancel', 'cancellation', 'cancelled', 'canceled', 'money back', 'paisa wapas', 'paise wapas', 'paisa vapas', 'paise vapas', 'return my money', 'taka ferot', 'refund policy', 'unsubscribe', 'chargeback'] },
    { name: 'Certificate', keywords: ['certificate', 'certificates', 'certification', 'certified', 'certifcate', 'certficate', 'certificat', 'sertificate', 'cert', 'e certificate', 'praman patra'] },
    { name: 'Recording / Replay', keywords: ['recording', 'recordings', 'record', 'recorded', 'replay', 're play', 'playback', 'rewatch', 're watch', 'watch later', 'video milega', 'video milegi', 'video mil', 'recording milega', 'recording milegi', 'recording link', 'session video', 'rec', 'recap video'] },
    { name: 'Pricing / Payment', keywords: ['price', 'prices', 'pricing', 'fee', 'fees', 'cost', 'costs', 'costing', 'pay', 'paid', 'paying', 'payment', 'payments', 'emi', 'upi', 'discount', 'discounts', 'charge', 'charges', 'charged', 'amount', 'rupees', 'rupee', 'rs', 'inr', 'free', 'how much fee', 'how much cost', 'how much price', 'how much money', 'how much is the', 'how much does', 'kitna paisa', 'kitne paise', 'kitne ka', 'kitne rupaye', 'kitne rupees', 'kitni fees', 'kitna fees', 'daam', 'koto taka', 'gpay', 'google pay', 'paytm', 'phonepe', 'phone pe', 'credit card', 'debit card', 'installment', 'instalment', 'booking fee', 'booking amount', 'transaction', 'invoice', 'gst', 'razorpay', 'payment link', 'deducted'] },
    { name: 'Enrollment / Registration', keywords: ['enroll', 'enrol', 'enrolled', 'enrolment', 'enrollment', 'register', 'registration', 'registered', 'admission', 'admissions', 'seat', 'seats', 'program details', 'programme details', 'course details', 'join the program', 'join program', 'join the course', 'join course', 'join the mentorship', 'how to join the', 'application form', 'how to apply', 'apply for', 'sign up', 'signup', 'next batch', 'new batch', 'upcoming batch', 'membership', 'mentorship', 'eligibility', 'eligible', 'onboarding', 'inner circle', 'book my seat', 'book seat', 'kaise join', 'join kaise'] },
    { name: 'Bonus / Offer', keywords: ['bonus', 'bonuses', 'offer', 'offers', 'gift', 'gifts', 'freebie', 'freebies', 'coupon', 'coupons', 'coupon code', 'promo', 'promo code', 'scholarship', 'giveaway', 'early bird', 'limited offer', 'voucher', 'cashback', 'reward', 'rewards', 'special offer', 'combo'] },
    { name: 'Materials / Notes', keywords: ['pdf', 'pdfs', 'notes', 'note', 'ppt', 'ppts', 'pptx', 'slides', 'slide', 'material', 'materials', 'study material', 'worksheet', 'worksheets', 'handout', 'handouts', 'deck', 'presentation', 'resource', 'resources', 'document', 'documents', 'docs', 'template', 'templates', 'prompt', 'prompts', 'ebook', 'e book', 'cheat sheet', 'cheatsheet', 'spreadsheet', 'sheet', 'sheets', 'file', 'files', 'notes milega', 'notes milegi', 'source code', 'assignment', 'assignments', 'homework', 'list of tools', 'tools list', 'tool list'] },
    { name: 'Joining / Link / Access', keywords: ['link', 'links', 'join', 'joining', 'unable to join', 'not able to join', 'cant join', 'cannot join', 'can not join', 'could not join', 'unable to access', 'access', 'login', 'log in', 'logged out', 'logout', 'sign in', 'password', 'passcode', 'meeting id', 'meeting code', 'zoom id', 'zoom link', 'waiting room', 'allow me', 'admit me', 'let me in', 'kicked out', 'removed from', 'disconnected', 'rejoin', 're join', 'invite', 'invitation'] },
    { name: 'Audio / Video Issue', keywords: ['audio', 'voice', 'sound', 'not audible', 'audible', 'inaudible', 'mic', 'mike', 'screen not visible', 'screen is not visible', 'screen not showing', 'screen not clear', 'screen blank', 'blank screen', 'black screen', 'screen is black', 'screen nahi', 'screen dikh', 'screen visible', 'video not', 'video is not', 'no video', 'lag', 'lagging', 'buffering', 'buffer', 'echo', 'noise', 'noisy', 'disturbance', 'awaz', 'awaaz', 'aawaz', 'aawaj', 'awaj', 'avaj', 'avaz', 'sunai', 'sunayi', 'sunaai', 'not clear', 'clear nahi', 'frozen', 'freeze', 'freezing', 'stuck', 'hanging', 'network', 'connectivity', 'low volume', 'volume low', 'volume is low', 'volume is very low', 'increase volume', 'increase the volume', 'volume kam', 'volume badhao', 'louder', 'cant hear', 'cannot hear', 'can not hear', 'not hearing', 'no audio', 'no sound', 'dikh nahi', 'dikhai nahi', 'nahi dikh', 'shona jacche na', 'shunte parchi na', 'dekhte parchi na', 'awaj asche na', 'zoom in', 'zoom out', 'font size', 'text is small', 'not visible', 'visible nahi', 'blur', 'blurry', 'pixelated'] },
    { name: 'Language Request', keywords: ['hindi', 'english', 'bengali', 'bangla', 'tamil', 'telugu', 'kannada', 'malayalam', 'marathi', 'gujarati', 'punjabi', 'odia', 'urdu', 'in hindi', 'hindi me', 'hindi mein', 'english please', 'language', 'languge', 'langauge', 'translate', 'translation', 'bhasha', 'hinglish'] },
    { name: 'Schedule / Timing', keywords: ['what time', 'which time', 'at what time', 'till what time', 'time kya', 'time will be', 'session time', 'class time', 'start time', 'end time', 'time table', 'timetable', 'how much time', 'kitna time', 'timing', 'timings', 'tomorrow', 'tmrw', 'tmr', 'kal', 'next session', 'next class', 'day 1', 'day 2', 'day 3', 'day 4', 'day1', 'day2', 'day3', 'day4', 'kitne baje', 'kitni baje', 'kab', 'kab se', 'kab tak', 'kobe', 'kokhon', 'schedule', '"start"', 'starting', 'started', 'starts', 'end', 'ending', 'ends', 'duration', 'how long', 'how many days', 'how many hours', 'today', 'tonight', 'date', 'dates', '"break"', 'kitni der', 'kitna time', 'kitna samay', 'last day', 'next day'] },
    { name: 'Support / Contact', keywords: ['contact', 'contact number', 'phone number', 'mobile number', 'mobile no', 'whatsapp', 'whats app', 'watsapp', 'whatsap', 'call me', 'callback', 'call back', 'give me a call', 'email', 'e mail', 'mail', 'mail id', 'email id', 'customer support', 'support team', 'support number', 'support email', 'tech support', 'technical support', 'helpline', 'help line', 'customer care', 'reach you', 'dm me', 'message me', 'team number', 'counsellor', 'counselor', 'talk to someone', 'speak to someone', 'help desk', 'helpdesk', 'grievance'] },
    { name: 'Course Content Doubt', keywords: ['explain', 'explanation', 'explained', 'doubt', 'doubts', 'strategy', 'strategies', 'how to', 'how do', 'how does', 'how can', 'what is', 'what are', 'what does', 'meaning', 'means', 'meant', 'difference', 'differentiate', 'example', 'examples', 'samjha', 'samjhao', 'samjhaye', 'samajh', 'samjh', 'samaj nahi', 'bujhte', 'bujhlam', 'bujhini', 'clarify', 'clarification', 'not understood', 'didnt understand', 'dont understand', 'do not understand', 'not able to understand', 'didnt get', 'did not get', 'not getting', 'repeat', 'once again', 'one more time', 'concept', 'concepts', 'question', 'questions', 'confused', 'confusion', 'why'] },
  ];

  // Small-talk lexicons (tokens after normalizeText, which collapses 3+ repeated letters)
  const GREET_CORE = new Set('hi hii hey heya hello helo hellow hlo hlw hallo namaste namaskar namaskaram nomoskar pranam vanakkam gm ge gn morning evening afternoon night welcome greetings salaam salam assalamualaikum jai hind radhe ram sasriakal'.split(' '));
  const THANKS_CORE = new Set('thanks thank thanku thanq thankyou thnx thnks thx ty tq tqsm tysm dhanyavad dhanyawad dhanyavaad dhanyabad shukriya dhonnobad nandri appreciate appreciated grateful great awesome amazing nice super superb excellent wonderful wow impressed informative useful helpful fantastic brilliant lovely best mindblowing blowing love loved liked enjoyed enjoying insightful valuable fabulous outstanding perfect beautiful'.split(' '));
  const ACK_CORE = new Set('ok okay okey okk k kk yes yess yea yeah ya yaa yah yep yup y s no nope nah n done noted sure got understood ready haan han ha haa hmm hm accha acha achha theek thik right correct fine alright allright cool agreed agree same clear true exactly absolutely definitely course gaya hogaya ho liya diya'.split(' '));
  const ENGAGE_CORE = new Set('me mee too present here joined'.split(' '));
  const FILLER = new Set('sir sirr sirji mam maam madam mem ma ji jee all everyone everybody guys team dear friends bro bhai didi di you u to so very much and the a for this session is was it really also again please pls plz i am we are good my of from'.split(' '));
  const DEFAULT_REQUEST_WORDS = ['please', 'pls', 'plz', 'plss', 'kindly', 'help', 'confirm', 'share', 'send', 'provide', 'guide', 'assist', 'chahiye', 'dijiye', 'dedo', 'bhejo', 'bhej', 'batao', 'bataye', 'bataiye'];
  const THANKS_OVERRIDE_BLOCKERS = new Set(['need', 'want', 'give']);
  const STOPWORDS = new Set(('the and for you are can this that with have has had was were will would could should what how when where why which who whom your our their there here from into about just also very much more some any all not but get got its it is am be been being does did doing done sir mam madam please pls plz one two out over then than them they she him her his hers its yes now okay like need want know make made such only even same each other '
    + 'hai hain kya kab kaise kitna kitne kahan kyun nahi nhi aur bhi toh to ka ki ke ko se me mein par ho hoga hogi raha rahi rahe tha thi the ye yeh woh wo kar karo karna kuch abhi aap app ji').split(' '));
  const NAME_TITLES = new Set('dr mr mrs ms miss er ca cs prof adv ar md sri shri smt'.split(' '));
  const FIRSTNAME_STOP = new Set('sir mam madam team all hi hello dear the admin host user guest'.split(' '));

  const BOT_SENDER_RE = /(fireflies|otter\.ai|otter assistant|read\.ai|fathom|tl;?dv|notetaker|note taker|meeting assistant|ai companion|recall\.ai)/i;
  const BOT_TEXT_RE = /(invited Fireflies\.ai|'\/ff pause'|Otter\.ai is (now )?(recording|transcribing)|read\.ai meeting notes)/i;
  const STAFF_SUFFIX_RE = /\((?:host|co-?host|panel+ist|organi[sz]er|moderator)\)/i;

  /* =====================================================================
   * 2. Text utilities
   * ===================================================================== */

  const RE_EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

  /** Lowercase, strip apostrophes, emojis and punctuation, collapse 3+ repeated letters and spaces. Keeps Indic letters and marks. */
  function normalizeText(s) {
    return String(s == null ? '' : s).normalize('NFKC').toLowerCase()
      .replace(/['’‘`´]/g, '')
      .replace(RE_EMOJI, ' ')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .replace(/(\p{L})\1{2,}/gu, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Name key used to compare people: case-insensitive, emojis and role suffixes removed, spaces collapsed. Punctuation is kept. */
  function normalizeName(s) {
    return String(s == null ? '' : s).normalize('NFKC')
      .replace(RE_EMOJI, ' ')
      .replace(/\((?:host|co-?host|panel+ist|guest|me|organi[sz]er|moderator|speaker)\)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function splitLines(text) {
    let s = String(text == null ? '' : text);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    if (s === '') return [];
    const lines = s.split(/\r\n|\n|\r/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  function parseTime(raw) {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s?([AaPp])?/.exec(String(raw || '').trim());
    if (!m) return null;
    let h = +m[1];
    const mi = +m[2], se = m[3] ? +m[3] : 0;
    if (m[4]) { const pm = /p/i.test(m[4]); h = (h % 12) + (pm ? 12 : 0); }
    return h * 3600 + mi * 60 + se;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtClock(secs) {
    if (secs == null || !isFinite(secs)) return '';
    let s = Math.round(secs) % 86400; if (s < 0) s += 86400;
    return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor((s % 3600) / 60)) + ':' + pad2(s % 60);
  }
  function fmtDuration(sec) {
    if (sec == null || !isFinite(sec)) return '—';
    sec = Math.round(sec);
    if (sec < 60) return sec + 's';
    if (sec < 3600) return Math.floor(sec / 60) + 'm ' + pad2(sec % 60) + 's';
    return Math.floor(sec / 3600) + 'h ' + pad2(Math.floor((sec % 3600) / 60)) + 'm';
  }
  function dateAdd(iso, days) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days));
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function todayIso() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function round1(x) { return Math.round(x * 10) / 10; }
  function median(arr) {
    if (!arr.length) return null;
    const a = arr.slice().sort((x, y) => x - y), mid = a.length >> 1;
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }
  function mean(arr) { return arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null; }
  function pct(n, d) { return d ? round1((n / d) * 100) : 0; }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function dateFromFilename(name) {
    const s = String(name || '');
    let m = s.match(/(20\d{2})[-_. ]?(0[1-9]|1[0-2])[-_. ]?(0[1-9]|[12]\d|3[01])/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/(0[1-9]|[12]\d|3[01])[-_. ](0[1-9]|1[0-2])[-_. ](20\d{2})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return '';
  }
  function labelFromFilename(name) {
    const m = String(name || '').match(/\bday[\s_-]*(\d{1,2})(?!\d)/i);
    return m ? 'Day ' + (+m[1]) : '';
  }

  /** Small synchronous 53-bit hash, used when crypto.subtle is unavailable. */
  function cyrb53(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'c53-' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }
  async function hashText(text) {
    const norm = splitLines(text).join('\n');
    try {
      if (root.crypto && root.crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm));
        return 'sha256-' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* fall through */ }
    return cyrb53(norm);
  }

  /* =====================================================================
   * 3. Parser
   * ===================================================================== */

  const TIME_SRC = '(\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?[AaPp]\\.?[Mm]\\.?)?)';
  // Newer Zoom versions put the date before the time: "2026-11-29 10:49:18 From …". Group 1 = optional date, 2 = time, 3 = rest.
  const DATE_SRC = '(?:(\\d{4}[-/]\\d{2}[-/]\\d{2})[\\t T]+)?';
  const RE_FROM = new RegExp('^' + DATE_SRC + TIME_SRC + '[\\t ]+From[\\t ]+(.+)$');
  const RE_CLOUD = new RegExp('^' + TIME_SRC + '\\t\\s*([^\\t]+?)\\s*:\\t(.*)$');

  // Recipient phrases that are a fixed string (anchored at the end of the header)
  const LITERAL_RCPT = [
    { re: /^(.+)\s+to\s+(Everyone)$/i, type: 'everyone' },
    { re: /^(.+)\s+to\s+(All panelists and attendees)$/i, type: 'everyone' },
    { re: /^(.+)\s+to\s+(Hosts? (?:and|&) (?:panelists|panellists|co-?hosts)|All panelists|Panelists|Hosts?)$/i, type: 'hosts_panelists' },
    { re: /^(.+)\s+to\s+(Me)$/i, type: 'direct', directKind: 'me' },
  ];
  // Recipient phrases containing a person's name: "<Name>, Hosts and panelists" and "<Name>(Direct Message)" / "(privately)"
  const NAMED_RCPT = [
    { re: /^(.+?)\s*,\s*(Hosts? (?:and|&) panel+ists)$/i, directKind: 'named_hosts' },
    { re: /^(.+?)\s*\((Direct Message|Privately|Private|Direct)\)$/i, directKind: 'dm' },
  ];

  function toSplits(inner) {
    const out = [];
    const re = /\s+to\s+/g;
    let m;
    while ((m = re.exec(inner))) {
      const left = inner.slice(0, m.index).trim();
      const right = inner.slice(m.index + m[0].length).trim();
      if (left && right) out.push({ sender: left, rest: right });
      re.lastIndex = m.index + 1;
    }
    return out;
  }

  /** Split "Sender to Recipient" anchored on known recipient phrases. Returns candidates (more than one = ambiguous). */
  function splitSenderRecipient(body, allowFallback) {
    body = body.trim();
    for (const p of LITERAL_RCPT) {
      const m = body.match(p.re);
      if (m && m[1].trim()) {
        return {
          type: p.type, directKind: p.directKind || '',
          cands: [{ sender: m[1].trim(), recipientRaw: m[2], recipientName: p.directKind === 'me' ? 'Me' : '' }],
        };
      }
    }
    for (const p of NAMED_RCPT) {
      const m = body.match(p.re);
      if (!m) continue;
      const suffix = body.slice(m[1].length); // e.g. ", Hosts and panelists" or "(Direct Message)"
      const splits = toSplits(m[1]);
      if (!splits.length) continue;
      return {
        type: 'direct', directKind: p.directKind,
        cands: splits.map(s => ({ sender: s.sender, recipientName: s.rest, recipientRaw: s.rest + suffix })),
      };
    }
    if (allowFallback) {
      const splits = toSplits(body);
      if (splits.length) {
        return { type: 'unknown', directKind: '', fallback: true, cands: splits.map(s => ({ sender: s.sender, recipientName: s.rest, recipientRaw: s.rest })) };
      }
    }
    return null;
  }

  /** Parse one line as a message header. Returns null (not a header), {invalid:true} or a header object. */
  function parseHeaderLine(line, fmt) {
    const h = parseHeaderLineInner(line, fmt);
    if (h && !h.invalid) {
      const m = RE_FROM.exec(line);
      h.date = m && m[1] ? m[1].replace(/\//g, '-') : '';
    }
    return h;
  }
  function parseHeaderLineInner(line, fmt) {
    if (!line || /^\s/.test(line)) return null;
    const m = RE_FROM.exec(line);
    if (m) {
      const time = m[2];
      const rest = m[3].replace(/\s+$/, '');
      if (fmt !== 'zoom-1line' && rest.endsWith(':')) {
        const r = splitSenderRecipient(rest.slice(0, -1), fmt === 'zoom-2line' || fmt === 'unknown');
        if (r) return Object.assign({ time, text: null, style: '2line' }, r);
      }
      // single-line: "<Sender> to <Recipient>:<TAB or spaces><text>"
      const colon = /:(?=\s|$)/g;
      let c;
      while ((c = colon.exec(rest))) {
        const r = splitSenderRecipient(rest.slice(0, c.index), false);
        if (r) return Object.assign({ time, text: rest.slice(c.index + 1).trim(), style: '1line' }, r);
      }
      // very old single-line format without a recipient: "<Sender> : <text>"
      const k = rest.search(/\s*:\s/);
      if (k > 0) {
        return { time, text: rest.slice(k).replace(/^\s*:\s/, '').trim(), style: '1line', type: 'unknown', directKind: '', noRecipient: true, cands: [{ sender: rest.slice(0, k).trim(), recipientName: '', recipientRaw: '' }] };
      }
      if (fmt === 'zoom-1line' && rest.endsWith(':')) {
        const r = splitSenderRecipient(rest.slice(0, -1), true);
        if (r) return Object.assign({ time, text: '', style: '1line' }, r);
      }
      return { invalid: true };
    }
    const cm = RE_CLOUD.exec(line);
    if (cm) {
      return { time: cm[1], text: cm[3].trim(), style: 'cloud', type: 'unknown', directKind: '', noRecipient: true, cands: [{ sender: cm[2].trim(), recipientName: '', recipientRaw: '' }] };
    }
    return null;
  }

  const FORMAT_LABELS = {
    'zoom-2line': 'Zoom, two-line (header + tab-indented text)',
    'zoom-1line': 'Zoom, single-line (tab-separated)',
    'zoom-cloud': 'Zoom cloud-recording chat (elapsed time)',
    'unknown': 'Unrecognised format',
  };

  function detectFormat(lines) {
    let two = 0, one = 0, cloud = 0, seen = 0;
    for (let i = 0; i < lines.length && seen < 4000; i++) {
      const l = lines[i];
      if (!l.trim()) continue;
      seen++;
      if (/^\s/.test(l)) continue;
      const m = RE_FROM.exec(l);
      if (m) { if (/:\s*$/.test(m[3])) two++; else one++; continue; }
      if (RE_CLOUD.test(l)) cloud++;
    }
    if (!two && !one && !cloud) return 'unknown';
    if (two >= one && two >= cloud) return 'zoom-2line';
    if (one >= cloud) return 'zoom-1line';
    return 'zoom-cloud';
  }

  function detectMeta(text) {
    const out = { kind: 'message', text, replyToSnippet: '', reactionTarget: '', reactionEmoji: '', systemReason: '', edited: false };
    let t = text;
    const firstNl = t.indexOf('\n');
    const first = firstNl < 0 ? t : t.slice(0, firstNl);
    let m = first.match(/^Replying to\s+["“](.*)["”]\s*:?\s*$/) || first.match(/^Replying to\s+(.+?)\s*:\s*$/);
    if (m) {
      out.kind = 'reply';
      out.replyToSnippet = m[1].trim();
      t = firstNl < 0 ? '' : t.slice(firstNl + 1).trim();
    }
    if (out.kind === 'message') {
      m = t.match(/^Reacted to\s+["“]?([\s\S]*?)["”]?\s+with\s+(\S+)\s*$/);
      if (m) { out.kind = 'reaction'; out.reactionTarget = m[1]; out.reactionEmoji = m[2]; }
      else {
        m = t.match(/^Removed an?\s+(\S+)\s+reaction from\s+["“]?([\s\S]*?)["”]?\s*$/);
        if (m) { out.kind = 'reaction'; out.reactionTarget = m[2]; out.reactionEmoji = m[1]; out.systemReason = 'reaction removed'; }
      }
    }
    if (out.kind === 'message' || out.kind === 'reply') {
      if (/^(this message (has been|was) (deleted|removed)|message (deleted|removed))\.?$/i.test(t)) { out.kind = 'system'; out.systemReason = 'deleted message'; }
      else if (/^(Sent|Shared) a file:?\s|^File:\s/.test(t)) { out.kind = 'system'; out.systemReason = 'file share'; }
      const e = t.replace(/\s*\(edited\)\s*$/i, '');
      if (e !== t) { out.edited = true; t = e; }
    }
    out.text = t;
    return out;
  }

  /**
   * Parse a Zoom saved-chat file into message records.
   * Every non-blank line ends up inside a record (lineStart..lineEnd) or in `unparsed`.
   */
  function parseFile(text) {
    const lines = splitLines(text);
    const format = detectFormat(lines);
    const raw = [];
    const unparsed = [];
    const warnings = { untabbed: [], ambiguous: [], unknownRecipient: [], midnight: [], backwards: [] };
    let cur = null, blank = 0, lastBad = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], n = i + 1;
      if (line.trim() === '') { blank++; if (cur) cur.body.push(''); continue; }
      const h = parseHeaderLine(line, format);
      if (h && !h.invalid) {
        cur = { lineStart: n, lineEnd: n, h, body: [] };
        if (h.text) cur.body.push(h.text);
        raw.push(cur);
        lastBad = 0;
        continue;
      }
      if (h && h.invalid) {
        unparsed.push({ line: n, text: line, reason: 'Looks like a message header, but the sender and recipient could not be read' });
        cur = null; lastBad = n;
        continue;
      }
      if (!cur) {
        unparsed.push({ line: n, text: line, reason: lastBad ? 'Belongs to the unreadable header at line ' + lastBad : 'Appears before the first message header' });
        continue;
      }
      if (format === 'zoom-2line' && line[0] !== '\t') warnings.untabbed.push(n);
      cur.body.push(line);
      cur.lineEnd = n;
    }

    const known = new Set();
    for (const r of raw) if (r.h.cands.length === 1) known.add(normalizeName(r.h.cands[0].sender));

    let prevSecs = null, dayOffset = 0;
    const firstDated = raw.find(r => r.h.date);
    const firstDate = firstDated ? firstDated.h.date : '';
    const daysFromFirst = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(+firstDate.slice(0, 4), +firstDate.slice(5, 7) - 1, +firstDate.slice(8, 10))) / 86400000);
    const records = raw.map((r, idx) => {
      const h = r.h;
      let c = h.cands[0], ambiguous = false;
      if (h.cands.length > 1) {
        ambiguous = true;
        const bySender = h.cands.filter(x => known.has(normalizeName(x.sender)));
        const byRcpt = h.cands.filter(x => x.recipientName && known.has(normalizeName(x.recipientName)));
        let note = 'could not resolve; used the first " to "';
        if (bySender.length === 1) { c = bySender[0]; note = 'resolved using a sender name seen elsewhere in the file'; }
        else if (byRcpt.length === 1) { c = byRcpt[0]; note = 'resolved using a recipient name seen elsewhere in the file'; }
        warnings.ambiguous.push({ line: r.lineStart, note });
      }
      if (h.type === 'unknown' && !h.noRecipient) warnings.unknownRecipient.push(r.lineStart);
      const text = r.body.map(l => l.replace(/^\t/, '').trim()).join('\n').trim();
      const meta = detectMeta(text);
      const secs = parseTime(h.time);
      if (h.date && firstDate) {
        // The header carries its own date: use it instead of guessing midnight crossings.
        const off = daysFromFirst(h.date);
        if (off > dayOffset) warnings.midnight.push(r.lineStart);
        else if (prevSecs != null && secs != null && off === dayOffset && secs < prevSecs) warnings.backwards.push(r.lineStart);
        dayOffset = off;
      } else if (prevSecs != null && secs != null) {
        if (secs < prevSecs - MIDNIGHT_JUMP_SEC) { dayOffset++; warnings.midnight.push(r.lineStart); }
        else if (secs < prevSecs) warnings.backwards.push(r.lineStart);
      }
      if (secs != null) prevSecs = secs;
      const sender = c.sender;
      let kind = meta.kind, systemReason = meta.systemReason;
      if (BOT_SENDER_RE.test(sender) || BOT_TEXT_RE.test(meta.text)) { kind = 'system'; systemReason = 'bot / notetaker'; }
      return {
        idx,
        lineStart: r.lineStart,
        lineEnd: r.lineEnd,
        timeRaw: h.time,
        dateRaw: h.date || '',
        secs,
        dayOffset,
        sender,
        senderNormalized: normalizeName(sender),
        recipientRaw: c.recipientRaw,
        recipientType: h.type,
        directKind: h.directKind || '',
        recipientName: c.recipientName || '',
        text: meta.text,
        textNorm: normalizeText(meta.text),
        kind,
        replyToSnippet: meta.replyToSnippet,
        reactionTarget: meta.reactionTarget,
        reactionEmoji: meta.reactionEmoji,
        systemReason,
        edited: meta.edited,
        ambiguousHeader: ambiguous,
      };
    });

    let timeMode = 'clock', timeModeNote = '';
    if (format === 'zoom-cloud') { timeMode = 'elapsed'; timeModeNote = 'Cloud-recording chat files use time elapsed since the recording started.'; }
    else if (!firstDate && records.length && records[0].secs != null && records[0].secs <= 300 && !/[ap]/i.test(records[0].timeRaw)) {
      timeMode = 'elapsed'; timeModeNote = 'The first message is at ' + records[0].timeRaw + ', so these look like elapsed times. Change this if they are clock times.';
    }

    let replacementChars = 0;
    for (const l of lines) { const mm = l.match(/�/g); if (mm) replacementChars += mm.length; }

    return {
      format,
      formatLabel: FORMAT_LABELS[format] + (firstDate ? ', with dates' : ''),
      firstDate,
      timeMode,
      timeModeNote,
      lines,
      totalLines: lines.length,
      blankLines: blank,
      nonBlankLines: lines.length - blank,
      records,
      unparsed,
      warnings,
      replacementChars,
    };
  }

  function countLinesInRecords(parsed) {
    let c = 0;
    for (const r of parsed.records) {
      for (let n = r.lineStart; n <= r.lineEnd; n++) if (parsed.lines[n - 1].trim() !== '') c++;
    }
    return c;
  }

  /* =====================================================================
   * 4. Categories and query classification
   * ===================================================================== */

  function compileKeyword(raw) {
    let k = String(raw == null ? '' : raw).trim();
    if (!k) return null;
    let exact = false;
    if (/^".+"$/.test(k)) { exact = true; k = k.slice(1, -1); }
    const norm = normalizeText(k);
    if (!norm) return null;
    const letters = norm.replace(/\s/g, '').length;
    return { raw: String(raw).trim(), norm, whole: exact || letters <= 4 };
  }

  /** padded = ' ' + normalizedText + ' '. Keywords match from a word start; short (<=4 letters) or "quoted" ones match whole words only. */
  function keywordMatches(padded, kw) {
    return padded.indexOf(' ' + kw.norm + (kw.whole ? ' ' : '')) !== -1;
  }

  function compileCategories(list) {
    const seen = new Map();
    const out = (list || []).map((c, i) => {
      let name = String(c.name || '').trim() || 'Category ' + (i + 1);
      if (name === OTHER) name += ' (custom)';
      const n = (seen.get(name) || 0) + 1; seen.set(name, n);
      if (n > 1) name += ' (' + n + ')';
      const kws = (c.keywords || []).map(compileKeyword).filter(Boolean);
      // One combined regex per category for a fast "does anything match?" test.
      // Normalised text and keywords contain only letters, marks, digits and single spaces, so no escaping is needed.
      const alts = kws.map(k => k.norm.replace(/[^\p{L}\p{M}\p{N} ]/gu, '') + (k.whole ? '(?= |$)' : '')).filter(Boolean);
      const re = alts.length ? new RegExp('(?:^| )(?:' + alts.join('|') + ')', 'u') : null;
      return { id: c.id != null ? c.id : 'c' + i, name, priority: i + 1, kws, re };
    });
    return out;
  }

  function matchCategories(norm, cats) {
    const padded = ' ' + norm + ' ';
    const res = [];
    for (const c of cats) {
      if (c.re && !c.re.test(norm)) continue;
      let best = null;
      for (const kw of c.kws) if (keywordMatches(padded, kw) && (!best || kw.norm.length > best.norm.length)) best = kw;
      if (best) res.push({ cat: c, kw: best });
    }
    return res;
  }

  /** Look a token up in a lexicon, falling back to the token with doubled letters squeezed ("yees" -> "yes", "hii" -> "hi"). */
  function inLex(set, tok) { return set.has(tok) || set.has(tok.replace(/(\p{L})\1+/gu, '$1')); }

  function smallTalkType(tokens) {
    if (!tokens.length) return '';
    let g = false, t = false, a = false;
    for (const tok of tokens) {
      if (FILLER.has(tok)) continue;
      if (inLex(THANKS_CORE, tok)) t = true;
      else if (inLex(GREET_CORE, tok)) g = true;
      else if (inLex(ACK_CORE, tok)) a = true;
      else return '';
    }
    if (t) return NQ.thanks;
    if (g) return NQ.greeting;
    if (a) return NQ.ack;
    return '';
  }
  function isEngagementLexicon(tokens) {
    if (!tokens.length || tokens.length > 3) return false;
    let core = false;
    for (const tok of tokens) {
      if (ENGAGE_CORE.has(tok) || /^\d{1,3}$/.test(tok) || /^[a-d]$/.test(tok)) core = true;
      else if (!FILLER.has(tok)) return false;
    }
    return core;
  }

  /** Classify one customer message (role must already be 'customer'). */
  function classifyMessage(r, cats, qwords, requestWords, memo) {
    const res = { isQuery: false, category: '', nonQueryType: '', matchedKeyword: '', secondary: [] };
    if (r.kind === 'reaction') { res.nonQueryType = NQ.reaction; return res; }
    if (!/[\p{L}\p{N}]/u.test(r.text)) { res.nonQueryType = NQ.emoji; return res; }
    const tokens = r.tokens;
    let matches = memo ? memo.get(r.norm) : undefined;
    if (!matches) { matches = matchCategories(r.norm, cats); if (memo) memo.set(r.norm, matches); }
    const rw = requestWords || new Set();
    const qword = tokens.length > 0 && qwords.has(tokens[0]);
    const hasThanks = tokens.some(tk => inLex(THANKS_CORE, tk));
    const hasRequest = tokens.some(tk => rw.has(tk));
    const st = smallTalkType(tokens);
    if (st) { res.nonQueryType = r.burst && st === NQ.ack ? NQ.engagement : st; return res; }
    if (hasThanks && !r.hasQ && !qword && !hasRequest && !tokens.some(tk => THANKS_OVERRIDE_BLOCKERS.has(tk))) { res.nonQueryType = NQ.thanks; return res; }
    if (matches.length) {
      res.isQuery = true;
      res.category = matches[0].cat.name;
      res.matchedKeyword = matches[0].kw.raw;
      res.secondary = matches.slice(1).map(x => x.cat.name);
      return res;
    }
    if (r.hasQ || qword || hasRequest) { res.isQuery = true; res.category = OTHER; return res; }
    if (r.burst || isEngagementLexicon(tokens)) { res.nonQueryType = NQ.engagement; return res; }
    res.nonQueryType = NQ.other;
    return res;
  }

  /* =====================================================================
   * 5. Staff detection
   * ===================================================================== */

  function suggestNames(norm, senderNorms) {
    const squash = s => s.replace(/[^\p{L}\p{N}]/gu, '');
    const sq = squash(norm);
    const scored = [];
    for (const cand of senderNorms) {
      let d = levenshtein(norm, cand);
      if (sq && squash(cand) === sq) d = 0.5;
      else if (norm.length >= 4 && (cand.includes(norm) || norm.includes(cand)) && cand.length >= 4) d = Math.min(d, 1.5);
      if (d <= Math.max(2, Math.floor(norm.length * 0.25))) scored.push({ cand, d });
    }
    return scored.sort((a, b) => a.d - b.d).slice(0, 3).map(x => x.cand);
  }

  function buildStaffReport(sessions, enteredNames, unchecked) {
    const senders = new Map();
    for (const s of sessions) {
      for (const r of s.parsedRecords) {
        let x = senders.get(r.senderNormalized);
        if (!x) {
          x = { norm: r.senderNormalized, names: new Map(), total: 0, everyone: 0, namedHosts: 0, dmAttendee: 0, targets: new Set(), suffix: false, bot: false, hp: 0, sessions: new Map() };
          senders.set(r.senderNormalized, x);
        }
        x.names.set(r.sender, (x.names.get(r.sender) || 0) + 1);
        x.total++;
        x.sessions.set(s.label, (x.sessions.get(s.label) || 0) + 1);
        if (r.kind === 'system' && r.systemReason === 'bot / notetaker') x.bot = true;
        if (STAFF_SUFFIX_RE.test(r.sender)) x.suffix = true;
        if (r.kind === 'reaction') continue;
        if (r.recipientType === 'hosts_panelists') x.hp++;
        if (r.recipientType === 'everyone') x.everyone++;
        if (r.recipientType === 'direct' && r.directKind === 'named_hosts') { x.namedHosts++; x.targets.add(normalizeName(r.recipientName)); }
      }
    }
    // Direct messages count as evidence only when the recipient is an attendee (someone who wrote to Hosts and panelists)
    for (const s of sessions) {
      for (const r of s.parsedRecords) {
        if (r.kind === 'reaction' || r.recipientType !== 'direct' || r.directKind !== 'dm') continue;
        const tn = normalizeName(r.recipientName);
        const t = senders.get(tn);
        if (t && t.hp > 0) { const x = senders.get(r.senderNormalized); x.dmAttendee++; x.targets.add(tn); }
      }
    }
    const display = x => [...x.names.entries()].sort((a, b) => b[1] - a[1])[0][0];

    const enteredSeen = new Set();
    const entered = [];
    for (const rawName of enteredNames) {
      const name = String(rawName).trim();
      if (!name) continue;
      const norm = normalizeName(name);
      if (!norm || enteredSeen.has(norm)) continue;
      enteredSeen.add(norm);
      const x = senders.get(norm);
      entered.push({
        name, norm, found: !!x, messages: x ? x.total : 0,
        displayName: x ? display(x) : name,
        perSession: x ? [...x.sessions.entries()] : [],
        suggestions: x ? [] : suggestNames(norm, [...senders.keys()]).map(n => display(senders.get(n))),
      });
    }
    const enteredNorms = new Set(entered.map(e => e.norm));

    const detected = [];
    const bots = [];
    for (const x of senders.values()) {
      if (x.bot) { bots.push({ norm: x.norm, displayName: display(x), messages: x.total }); continue; }
      const ev = [];
      if (x.everyone) ev.push(x.everyone + ' message' + (x.everyone > 1 ? 's' : '') + ' to Everyone');
      if (x.namedHosts) ev.push(x.namedHosts + ' repl' + (x.namedHosts > 1 ? 'ies' : 'y') + ' addressed to a named attendee');
      if (x.dmAttendee) ev.push(x.dmAttendee + ' direct message' + (x.dmAttendee > 1 ? 's' : '') + ' to attendees');
      if (x.targets.size) ev.push('wrote to ' + x.targets.size + ' different ' + (x.targets.size > 1 ? 'people' : 'person'));
      if (x.suffix) ev.push('has a host/co-host/panelist suffix');
      if (x.everyone || x.namedHosts || x.dmAttendee || x.suffix) {
        detected.push({ norm: x.norm, displayName: display(x), evidence: ev, messages: x.total, inList: enteredNorms.has(x.norm), checked: !unchecked.has(x.norm) });
      }
    }
    detected.sort((a, b) => b.messages - a.messages);
    const staffSet = new Set(enteredNorms);
    for (const d of detected) if (d.checked) staffSet.add(d.norm);
    const variants = [];
    for (const x of senders.values()) if (x.names.size > 1) variants.push({ norm: x.norm, names: [...x.names.keys()] });
    const displayOf = norm => {
      if (senders.get(norm)) return display(senders.get(norm));
      const e = entered.find(x => x.norm === norm);
      return e ? e.name : norm;
    };
    return { entered, enteredNorms, detected, bots, staffSet, senders, variants, displayOf };
  }

  /* =====================================================================
   * 6. Analysis pipeline
   * ===================================================================== */

  function firstNameKey(norm) {
    const toks = normalizeText(norm).split(' ').filter(Boolean);
    while (toks.length > 1 && NAME_TITLES.has(toks[0])) toks.shift();
    const f = toks[0] || '';
    if (f.length < 3 || FIRSTNAME_STOP.has(f) || /^\d+$/.test(f)) return '';
    return f;
  }

  /**
   * input = {
   *   files: [{ id, name, label, date, startTime, timeMode, parsed }],
   *   staffNames: string[], uncheckedDetected: Set<string>,
   *   categories: [{name, keywords[]}], questionWords: string[],
   *   replyWindowMin, collapseRepeats, repeatWindowMin
   * }
   */
  function analyze(input) {
    const W = Math.max(0, Number(input.replyWindowMin) || 0) * 60;
    const repeatOn = input.collapseRepeats !== false;
    const RW = Math.max(0, Number(input.repeatWindowMin) || 0) * 60;
    const cats = compileCategories(input.categories || DEFAULT_CATEGORIES);
    const catNames = cats.map(c => c.name).concat([OTHER]);
    const qwords = new Set((input.questionWords || DEFAULT_QUESTION_WORDS).map(normalizeText).filter(Boolean));
    const requestWords = new Set((input.requestWords || DEFAULT_REQUEST_WORDS).map(normalizeText).filter(Boolean));
    const memo = new Map();

    const sessions = (input.files || []).map((f, i) => {
      const startSec = f.startTime ? parseTime(f.startTime) : null;
      return {
        id: f.id, index: i, label: f.label || 'Day ' + (i + 1), date: f.date || '', startTime: f.startTime || '',
        startSec, timeMode: f.timeMode || f.parsed.timeMode, name: f.name, parsed: f.parsed, parsedRecords: f.parsed.records,
      };
    });

    const staff = buildStaffReport(sessions, input.staffNames || [], input.uncheckedDetected || new Set());
    const mode = staff.enteredNorms.size > 0 ? 2 : 1;
    const staffSet = staff.staffSet;

    // ---- records with session context and roles
    for (const s of sessions) {
      s.records = s.parsedRecords.map(r0 => {
        const r = Object.assign({}, r0);
        r.session = s; r.fileId = s.id; r.sessionLabel = s.label; r.sessionDate = s.date; r.sourceFile = s.name;
        if (s.timeMode === 'elapsed') {
          r.t = (s.startSec || 0) + (r0.secs || 0);
          r.clock = s.startSec != null ? fmtClock(r.t) : '+' + fmtClock(r0.secs);
        } else {
          r.t = r0.dayOffset * 86400 + (r0.secs || 0);
          r.clock = fmtClock(r0.secs);
        }
        r.timestamp = (s.date && (s.timeMode !== 'elapsed' || s.startSec != null)) ? dateAdd(s.date, Math.floor(r.t / 86400)) + ' ' + fmtClock(r.t) : '';
        r.minutesFromStart = s.startSec != null ? round1((r.t - s.startSec) / 60) : null;
        r.role = r.kind === 'system' ? 'system' : (staffSet.has(r.senderNormalized) ? 'staff' : 'customer');
        r.reply = null; r.repeatOf = null; r.staffAction = ''; r.closed = [];
        return r;
      });
    }

    // ---- classify customer messages
    for (const s of sessions) {
      const cust = s.records.filter(r => r.role === 'customer');
      for (const r of cust) {
        r.norm = r.kind === 'reaction' ? '' : (r.textNorm != null ? r.textNorm : normalizeText(r.text));
        r.tokens = r.norm ? r.norm.split(' ') : [];
        r.hasQ = r.kind !== 'reaction' && /[?？¿]/.test(r.text);
        r.burst = false;
      }
      const groups = new Map();
      for (const r of cust) {
        if (r.kind === 'reaction' || !r.tokens.length || r.tokens.length > 5 || r.hasQ) continue;
        let g = groups.get(r.norm); if (!g) groups.set(r.norm, g = []);
        g.push(r);
      }
      for (const arr of groups.values()) {
        if (arr.length < BURST_MIN_CUSTOMERS) continue;
        arr.sort((a, b) => a.t - b.t || a.idx - b.idx);
        let lo = 0, hi = 0;
        for (let i = 0; i < arr.length; i++) {
          while (arr[lo].t < arr[i].t - BURST_WINDOW_SEC) lo++;
          while (hi < arr.length && arr[hi].t <= arr[i].t + BURST_WINDOW_SEC) hi++;
          if (hi - lo >= BURST_MIN_CUSTOMERS) {
            const set = new Set();
            for (let j = lo; j < hi && set.size < BURST_MIN_CUSTOMERS; j++) set.add(arr[j].senderNormalized);
            if (set.size >= BURST_MIN_CUSTOMERS) arr[i].burst = true;
          }
        }
      }
      for (const r of cust) Object.assign(r, classifyMessage(r, cats, qwords, requestWords, memo));
      if (repeatOn) {
        const kept = new Map();
        for (const r of cust) {
          if (!r.isQuery) continue;
          const key = r.senderNormalized + '\u0001' + r.norm;
          const k = kept.get(key);
          if (k && r.t - k.t <= RW && r.t >= k.t) {
            r.repeatCategory = r.category;
            r.isQuery = false; r.nonQueryType = NQ.repeat; r.repeatOf = k;
            r.category = ''; r.matchedKeyword = ''; r.secondary = [];
          } else kept.set(key, r);
        }
      }
      for (const r of cust) if (!r.isQuery) r.category = 'Non-query: ' + r.nonQueryType;
    }

    // ---- reply matching (mode 2)
    const ambiguousExplicit = [];
    if (mode === 2) {
      for (const s of sessions) matchReplies(s, staffSet, W, ambiguousExplicit);
    }

    // ---- aggregates
    const scopes = sessions.map(s => ({ key: s.id, label: s.label, sessions: [s] }));
    const combined = { key: 'all', label: 'All sessions', sessions };
    const agg = new Map();
    for (const sc of scopes.concat([combined])) agg.set(sc.key, aggregate(sc, mode, catNames, staff));

    // ---- reconciliation checks
    const checks = [];
    for (const s of sessions) {
      const inRec = countLinesInRecords(s.parsed);
      const un = s.parsed.unparsed.length;
      checks.push({ scope: s.label + ' (' + s.name + ')', name: 'Non-blank lines = lines inside records + unparsed lines', ok: s.parsed.nonBlankLines === inRec + un, detail: s.parsed.nonBlankLines + ' = ' + inRec + ' + ' + un });
    }
    for (const sc of scopes.concat([combined])) {
      const a = agg.get(sc.key);
      checks.push({ scope: sc.label, name: 'Records = customer + staff + system records', ok: a.records === a.customerMessages + a.staffRecords + a.systemRecords, detail: a.records + ' = ' + a.customerMessages + ' + ' + a.staffRecords + ' + ' + a.systemRecords });
      checks.push({ scope: sc.label, name: 'Customer messages = queries + non-queries', ok: a.customerMessages === a.queries + a.nonQueries, detail: a.customerMessages + ' = ' + a.queries + ' + ' + a.nonQueries });
      const catSum = [...a.categoryCounts.values()].reduce((x, y) => x + y, 0);
      checks.push({ scope: sc.label, name: 'Sum of category counts = total queries', ok: catSum === a.queries, detail: catSum + ' = ' + a.queries });
      const nqSum = [...a.nonQueryCounts.values()].reduce((x, y) => x + y, 0);
      checks.push({ scope: sc.label, name: 'Sum of non-query types = total non-queries', ok: nqSum === a.nonQueries, detail: nqSum + ' = ' + a.nonQueries });
      if (mode === 2) checks.push({ scope: sc.label, name: 'Replied + not replied = total queries', ok: a.replied + a.unanswered === a.queries, detail: a.replied + ' + ' + a.unanswered + ' = ' + a.queries });
    }

    return {
      version: VERSION, mode, sessions, scopes, combined, agg, staff, checks, catNames, cats,
      ambiguousExplicit,
      settings: { replyWindowMin: W / 60, collapseRepeats: repeatOn, repeatWindowMin: RW / 60 },
      allRecords: sessions.flatMap(s => s.records),
    };
  }

  function matchReplies(s, staffSet, W, ambiguousExplicit) {
    const custNames = new Map(); // norm -> display
    for (const r of s.records) if (r.role === 'customer' && !custNames.has(r.senderNormalized)) custNames.set(r.senderNormalized, r.sender);
    const firstCount = new Map();
    const firstOf = new Map();
    const fullNorm = new Map();
    for (const n of custNames.keys()) {
      const f = firstNameKey(n);
      firstOf.set(n, f);
      fullNorm.set(n, normalizeText(n));
      if (f) firstCount.set(f, (firstCount.get(f) || 0) + 1);
    }
    const open = new Map(); // customer norm -> [query records not yet replied, since last reply]
    const custMsgs = []; // all customer messages so far (for explicit lookups)

    const mark = (q, rec, method) => {
      if (q.reply) return false;
      q.reply = { staffNorm: rec.senderNormalized, staffName: rec.sender, record: rec, method, sec: Math.max(0, rec.t - q.t) };
      rec.closed.push(q);
      return true;
    };
    const closeOpen = (c, rec, method) => {
      const list = open.get(c) || [];
      let n = 0;
      for (const q of list) if (!q.reply && rec.t - q.t <= W && rec.idx > q.idx) { if (mark(q, rec, method)) n++; }
      open.set(c, []);
      return n;
    };

    for (const rec of s.records) {
      if (rec.role === 'customer') {
        if (rec.kind === 'reaction') continue;
        custMsgs.push(rec);
        if (rec.isQuery) { let l = open.get(rec.senderNormalized); if (!l) open.set(rec.senderNormalized, l = []); l.push(rec); }
        continue;
      }
      if (rec.role !== 'staff' || rec.kind === 'reaction') continue;

      let acted = false;
      let directTarget = '';
      if (rec.recipientType === 'direct' && rec.directKind !== 'me') directTarget = normalizeName(rec.recipientName);

      // 1. explicit "Replying to"
      if (rec.replyToSnippet) {
        const snip = normalizeText(rec.replyToSnippet.replace(/(\.\.\.|…)\s*$/, ''));
        if (snip) {
          const matches = [];
          for (let i = custMsgs.length - 1; i >= 0; i--) {
            const m = custMsgs[i];
            if (directTarget && custNames.has(directTarget) && m.senderNormalized !== directTarget) continue;
            // Zoom quotes the start of the original message (truncated with "..."), so the quote must be a prefix of the message.
            if (m.norm && m.norm.startsWith(snip)) matches.push(m);
          }
          const people = new Set(matches.map(m => m.senderNormalized));
          if (matches.length && people.size === 1) {
            let target = matches[0];
            if (target.repeatOf) target = target.repeatOf;
            if (target.isQuery) { mark(target, rec, 'explicit'); rec.staffAction = 'reply'; }
            else rec.staffAction = 'reply to a non-query message';
            acted = true;
          } else if (people.size > 1) {
            ambiguousExplicit.push({ session: s.label, line: rec.lineStart, snippet: rec.replyToSnippet, candidates: people.size });
            rec.staffAction = 'ambiguous "Replying to" (not counted)';
            acted = true;
          }
        }
      }
      // 2. direct message to the customer
      if (rec.recipientType === 'direct') {
        if (rec.directKind === 'me') { if (!acted) rec.staffAction = 'message to "Me" (person who saved the chat)'; }
        else if (staffSet.has(directTarget)) { if (!acted) rec.staffAction = 'internal (to another staff member)'; }
        else if (custNames.has(directTarget)) {
          const n = closeOpen(directTarget, rec, 'direct');
          if (n) rec.staffAction = 'reply';
          else if (!acted) rec.staffAction = 'direct message, no open query';
        } else if (!acted) rec.staffAction = 'direct message to an attendee who never wrote in chat';
        continue;
      }
      // 3. mention in a message to Everyone
      if (rec.recipientType === 'everyone') {
        const padded = ' ' + normalizeText(rec.text) + ' ';
        let n = 0;
        for (const [c, list] of open) {
          if (!list.some(q => !q.reply && rec.t - q.t <= W)) continue;
          const full = fullNorm.get(c);
          const f = firstOf.get(c);
          const hit = (full && padded.includes(' ' + full + ' ')) || (f && firstCount.get(f) === 1 && padded.includes(' ' + f + ' '));
          if (hit) n += closeOpen(c, rec, 'mention');
        }
        if (n) rec.staffAction = 'reply';
        else if (!acted) rec.staffAction = 'broadcast';
        continue;
      }
      if (!acted) rec.staffAction = rec.recipientType === 'hosts_panelists' ? 'to Hosts and panelists' : 'unknown recipient';
    }
  }

  function aggregate(scope, mode, catNames, staff) {
    const recs = scope.sessions.flatMap(s => s.records);
    const cust = recs.filter(r => r.role === 'customer');
    const queries = cust.filter(r => r.isQuery);
    const categoryCounts = new Map(catNames.map(n => [n, 0]));
    for (const q of queries) categoryCounts.set(q.category, (categoryCounts.get(q.category) || 0) + 1);
    const nonQueryCounts = new Map(NQ_ORDER.map(n => [n, 0]));
    for (const r of cust) if (!r.isQuery) nonQueryCounts.set(r.nonQueryType, (nonQueryCounts.get(r.nonQueryType) || 0) + 1);
    const staffRecs = recs.filter(r => r.role === 'staff');
    const systemRecs = recs.filter(r => r.role === 'system');

    const a = {
      records: recs.length,
      customerMessages: cust.length,
      queries: queries.length,
      nonQueries: cust.length - queries.length,
      repeats: nonQueryCounts.get(NQ.repeat) || 0,
      uniqueCustomers: new Set(cust.map(r => r.senderNormalized)).size,
      uniqueAskers: new Set(queries.map(r => r.senderNormalized)).size,
      staffRecords: staffRecs.length,
      systemRecords: systemRecs.length,
      categoryCounts, nonQueryCounts,
      replied: 0, unanswered: 0, medianResponse: null, avgResponse: null, methods: { explicit: 0, direct: 0, mention: 0 },
      staffRows: [], customers: [],
    };

    // customers
    const cmap = new Map();
    for (const r of cust) {
      let c = cmap.get(r.senderNormalized);
      if (!c) cmap.set(r.senderNormalized, c = { norm: r.senderNormalized, names: new Map(), messages: 0, queries: 0, replied: 0, perSession: new Map(), sessions: new Set() });
      c.names.set(r.sender, (c.names.get(r.sender) || 0) + 1);
      c.messages++;
      c.sessions.add(r.sessionLabel);
      if (r.isQuery) {
        c.queries++;
        c.perSession.set(r.fileId, (c.perSession.get(r.fileId) || 0) + 1);
        if (r.reply) c.replied++;
      }
    }
    a.customers = [...cmap.values()].map(c => ({
      norm: c.norm,
      name: [...c.names.entries()].sort((x, y) => y[1] - x[1])[0][0],
      variants: [...c.names.keys()],
      messages: c.messages, queries: c.queries, replied: c.replied, unanswered: c.queries - c.replied,
      perSession: c.perSession, sessions: [...c.sessions],
    })).sort((x, y) => y.queries - x.queries || y.messages - x.messages || x.name.localeCompare(y.name));

    if (mode === 2) {
      const replied = queries.filter(q => q.reply);
      a.replied = replied.length;
      a.unanswered = queries.length - replied.length;
      const secs = replied.map(q => q.reply.sec);
      a.medianResponse = median(secs);
      a.avgResponse = mean(secs);
      for (const q of replied) a.methods[q.reply.method]++;
      const smap = new Map();
      const get = norm => {
        let x = smap.get(norm);
        if (!x) smap.set(norm, x = { norm, name: staff.displayOf(norm), inList: staff.enteredNorms.has(norm), replied: 0, customers: new Set(), secs: [], explicit: 0, direct: 0, mention: 0, broadcast: 0, total: 0 });
        return x;
      };
      for (const n of staff.enteredNorms) get(n);
      for (const r of staffRecs) {
        if (r.kind === 'reaction') continue;
        const x = get(r.senderNormalized);
        x.total++;
        if (r.staffAction === 'broadcast') x.broadcast++;
      }
      for (const q of replied) {
        const x = get(q.reply.staffNorm);
        x.replied++; x.customers.add(q.senderNormalized); x.secs.push(q.reply.sec); x[q.reply.method]++;
      }
      a.staffRows = [...smap.values()].map(x => ({
        norm: x.norm, name: x.name, inList: x.inList, replied: x.replied, customersHelped: x.customers.size,
        medianResponse: median(x.secs), avgResponse: mean(x.secs), explicit: x.explicit, direct: x.direct, mention: x.mention,
        broadcast: x.broadcast, total: x.total,
      })).sort((p, q) => q.replied - p.replied || q.total - p.total || p.name.localeCompare(q.name));
    }

    // 5-minute timeline (per session)
    a.timeline = scope.sessions.map(s => {
      const buckets = new Map();
      for (const r of s.records) {
        if (r.role !== 'customer') continue;
        const b = Math.floor(r.t / 300) * 300;
        let x = buckets.get(b); if (!x) buckets.set(b, x = { start: b, queries: 0, messages: 0 });
        x.messages++; if (r.isQuery) x.queries++;
      }
      const keys = [...buckets.keys()].sort((p, q) => p - q);
      const out = [];
      if (keys.length) for (let b = keys[0]; b <= keys[keys.length - 1]; b += 300) out.push(buckets.get(b) || { start: b, queries: 0, messages: 0 });
      return { session: s, buckets: out };
    });
    return a;
  }

  /* =====================================================================
   * 7. Export tables (array-of-arrays; first row = header)
   * ===================================================================== */

  function sessionLabels(analysis) { return analysis.sessions.map(s => s.label); }

  function queryLogHeader(mode) {
    const h = ['session_label', 'session_date', 'source_file', 'line_number', 'time', 'customer_name', 'recipient', 'message', 'is_query', 'category', 'matched_keyword', 'secondary_categories'];
    if (mode === 2) h.push('replied', 'replied_by', 'reply_time', 'response_time_sec', 'match_method');
    h.push('line_end', 'repeat_of_line', 'minutes_from_start');
    return h;
  }
  function queryLogRow(r, mode) {
    const row = [r.sessionLabel, r.sessionDate, r.sourceFile, r.lineStart, r.clock, r.sender, r.recipientRaw,
      r.kind === 'reaction' ? '[reaction ' + r.reactionEmoji + ' to "' + r.reactionTarget + '"]' : r.text,
      r.isQuery ? 'yes' : 'no', r.category, r.matchedKeyword || '', (r.secondary || []).join('; ')];
    if (mode === 2) {
      if (r.isQuery) row.push(r.reply ? 'yes' : 'no', r.reply ? r.reply.staffName : '', r.reply ? r.reply.record.clock : '', r.reply ? r.reply.sec : '', r.reply ? r.reply.method : 'none');
      else row.push('', '', '', '', '');
    }
    row.push(r.lineEnd, r.repeatOf ? r.repeatOf.lineStart : '', r.minutesFromStart == null ? '' : r.minutesFromStart);
    return row;
  }

  function buildTables(analysis, opts) {
    opts = opts || {};
    const mode = analysis.mode;
    const S = analysis.sessions;
    const all = analysis.agg.get('all');
    const T = {};
    const now = new Date();
    const generated = opts.generatedAt || (todayIso() + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds()) + ' (local time)');

    // ---- Summary
    const sum = [];
    sum.push([TOOL_NAME + ' — Summary']);
    sum.push(['Generated', generated]);
    sum.push(['Tool version', VERSION]);
    sum.push(['Mode', mode === 2 ? '2 — Query + reply analysis (staff names entered)' : '1 — Query analysis (no staff names entered)']);
    if (mode === 2) sum.push(['Reply window (minutes)', analysis.settings.replyWindowMin]);
    sum.push(['Collapse repeated identical queries', analysis.settings.collapseRepeats ? 'On — same customer, same text, within ' + analysis.settings.repeatWindowMin + ' min' : 'Off']);
    sum.push([]);
    sum.push(['Sessions']);
    sum.push(['Session', 'Date', 'Start time', 'Source file', 'Format', 'Timestamps', 'Records', 'Unparsed lines']);
    for (const s of S) sum.push([s.label, s.date, s.startTime, s.name, s.parsed.formatLabel, s.timeMode, s.parsed.records.length, s.parsed.unparsed.length]);
    sum.push([]);
    sum.push(['Metric'].concat(S.map(s => s.label), ['All sessions']));
    const metric = (label, f) => sum.push([label].concat(S.map(s => f(analysis.agg.get(s.id))), [f(all)]));
    metric('Customer messages', a => a.customerMessages);
    metric('Queries', a => a.queries);
    metric('Non-queries', a => a.nonQueries);
    metric('Repeats collapsed (included in non-queries)', a => a.repeats);
    metric('Unique customers who wrote', a => a.uniqueCustomers);
    metric('Unique customers asking', a => a.uniqueAskers);
    if (mode === 2) {
      metric('Queries replied', a => a.replied);
      metric('% of queries replied', a => pct(a.replied, a.queries));
      metric('No reply found', a => a.unanswered);
      metric('Median response time (sec)', a => a.medianResponse == null ? '' : Math.round(a.medianResponse));
      metric('Average response time (sec)', a => a.avgResponse == null ? '' : Math.round(a.avgResponse));
      metric('Replies matched by explicit "Replying to"', a => a.methods.explicit);
      metric('Replies matched by direct message', a => a.methods.direct);
      metric('Replies matched by name mention', a => a.methods.mention);
    }
    metric('Staff records (excluded)', a => a.staffRecords);
    metric('System / bot records (excluded)', a => a.systemRecords);
    sum.push([]);
    sum.push(['Reconciliation checks']);
    sum.push(['Scope', 'Check', 'Result', 'Detail']);
    for (const c of analysis.checks) sum.push([c.scope, c.name, c.ok ? 'PASS' : 'FAIL', c.detail]);
    sum.push([]);
    sum.push(['Excluded senders (not counted as customers)']);
    sum.push(['Name', 'Reason', 'Messages']);
    for (const e of analysis.staff.entered) if (e.found) sum.push([e.displayName, 'Staff — entered by you', e.messages]);
    for (const d of analysis.staff.detected) if (d.checked && !d.inList) sum.push([d.displayName, 'Staff — detected: ' + d.evidence.join('; '), d.messages]);
    for (const b of analysis.staff.bots) sum.push([b.displayName, 'Bot / notetaker', b.messages]);
    const notFound = analysis.staff.entered.filter(e => !e.found);
    if (notFound.length) {
      sum.push([]);
      sum.push(['Entered staff names never found in chat']);
      for (const e of notFound) sum.push([e.name, e.suggestions.length ? 'Did you mean: ' + e.suggestions.join(', ') : '']);
    }
    sum.push([]);
    sum.push(['Notes']);
    sum.push(['Customers are matched across sessions by display name (case and extra spaces ignored). Display names are not unique IDs: two people with the same name are counted as one, and one person who renames is counted twice.']);
    sum.push(['Every row in Query_Log points to the source file and line number(s) it came from.']);
    if (mode === 2) sum.push(['Replies are matched only by: explicit "Replying to" quote, a direct message to the customer within the reply window, or a message to Everyone that names the customer within the window. Anything else is "No reply found".']);
    T.Summary = sum;

    // ---- Category_Breakdown
    const cb = [];
    const head = ['Category', 'Type'];
    for (const s of S) head.push(s.label + ' count', s.label + ' %');
    head.push('All sessions count', 'All sessions %', '% basis');
    cb.push(head);
    for (const name of analysis.catNames) {
      const row = [name, 'Query'];
      for (const s of S) { const a = analysis.agg.get(s.id); const n = a.categoryCounts.get(name) || 0; row.push(n, pct(n, a.queries)); }
      const n = all.categoryCounts.get(name) || 0; row.push(n, pct(n, all.queries), '% of queries');
      cb.push(row);
    }
    { const row = ['Total queries', 'Query']; for (const s of S) { const a = analysis.agg.get(s.id); row.push(a.queries, pct(a.queries, a.customerMessages)); } row.push(all.queries, pct(all.queries, all.customerMessages), '% of customer messages'); cb.push(row); }
    for (const name of NQ_ORDER) {
      const row = ['Non-query: ' + name, 'Non-query'];
      for (const s of S) { const a = analysis.agg.get(s.id); const n = a.nonQueryCounts.get(name) || 0; row.push(n, pct(n, a.customerMessages)); }
      const n = all.nonQueryCounts.get(name) || 0; row.push(n, pct(n, all.customerMessages), '% of customer messages');
      cb.push(row);
    }
    { const row = ['Total customer messages', 'All']; for (const s of S) { const a = analysis.agg.get(s.id); row.push(a.customerMessages, 100); } row.push(all.customerMessages, 100, ''); cb.push(row); }
    T.Category_Breakdown = cb;

    // ---- Query_Log
    const log = [queryLogHeader(mode)];
    for (const r of analysis.allRecords) if (r.role === 'customer') log.push(queryLogRow(r, mode));
    T.Query_Log = log;

    // ---- Staff_Performance and Unanswered_Queries (mode 2 only)
    if (mode === 2) {
      const sp = [['staff_name', 'in_your_staff_list', 'session', 'queries_replied', 'unique_customers_helped', 'median_response_sec', 'avg_response_sec', 'replies_explicit', 'replies_direct', 'replies_mention', 'broadcast_messages', 'total_messages']];
      const rowOf = (x, label) => [x.name, x.inList ? 'yes' : 'no (detected)', label, x.replied, x.customersHelped, x.medianResponse == null ? '' : Math.round(x.medianResponse), x.avgResponse == null ? '' : Math.round(x.avgResponse), x.explicit, x.direct, x.mention, x.broadcast, x.total];
      for (const x of all.staffRows) {
        sp.push(rowOf(x, 'All sessions'));
        for (const s of S) {
          const y = analysis.agg.get(s.id).staffRows.find(z => z.norm === x.norm);
          if (y && (y.total || y.replied)) sp.push(rowOf(y, s.label));
        }
      }
      T.Staff_Performance = sp;
      const un = [['session_label', 'session_date', 'source_file', 'line_number', 'time', 'customer_name', 'message', 'category', 'matched_keyword', 'minutes_from_start']];
      for (const r of analysis.allRecords) if (r.role === 'customer' && r.isQuery && !r.reply) un.push([r.sessionLabel, r.sessionDate, r.sourceFile, r.lineStart, r.clock, r.sender, r.text, r.category, r.matchedKeyword || '', r.minutesFromStart == null ? '' : r.minutesFromStart]);
      T.Unanswered_Queries = un;
    }

    // ---- Top_Customers
    const tcHead = ['customer_name', 'name_variants_merged', 'sessions_present'];
    for (const s of S) tcHead.push(s.label + ' queries');
    tcHead.push('total_queries', 'total_messages');
    if (mode === 2) tcHead.push('queries_replied', 'no_reply_found');
    const tc = [tcHead];
    for (const c of all.customers) {
      if (!c.queries && !opts.allCustomers) continue;
      const row = [c.name, c.variants.length > 1 ? c.variants.join(' | ') : '', c.sessions.join(', ')];
      for (const s of S) row.push(c.perSession.get(s.id) || 0);
      row.push(c.queries, c.messages);
      if (mode === 2) row.push(c.replied, c.unanswered);
      tc.push(row);
    }
    T.Top_Customers = tc;

    // ---- Queries_Over_Time
    const qt = [['session_label', 'bucket_start', 'bucket_end', 'queries', 'customer_messages']];
    for (const tl of all.timeline) {
      const s = tl.session;
      for (const b of tl.buckets) {
        const lab = x => (s.timeMode === 'elapsed' && s.startSec == null ? '+' : '') + fmtClock(x).slice(0, 5);
        qt.push([s.label, lab(b.start), lab(b.start + 300), b.queries, b.messages]);
      }
    }
    T.Queries_Over_Time = qt;

    // ---- Data_Quality
    const dq = [['session_label', 'source_file', 'format', 'timestamps', 'total_lines', 'blank_lines', 'non_blank_lines', 'lines_in_records', 'unparsed_lines', 'records', 'messages', 'reply_threads', 'reactions', 'system_lines', 'continuation_lines_without_tab', 'ambiguous_headers', 'unknown_recipient_headers', 'midnight_crossings', 'time_went_backwards', 'undecodable_characters']];
    for (const s of S) {
      const p = s.parsed, rs = p.records;
      dq.push([s.label, s.name, p.formatLabel, s.timeMode, p.totalLines, p.blankLines, p.nonBlankLines, countLinesInRecords(p), p.unparsed.length, rs.length,
        rs.filter(r => r.kind === 'message').length, rs.filter(r => r.kind === 'reply').length, rs.filter(r => r.kind === 'reaction').length, rs.filter(r => r.kind === 'system').length,
        p.warnings.untabbed.length, p.warnings.ambiguous.length, p.warnings.unknownRecipient.length, p.warnings.midnight.length, p.warnings.backwards.length, p.replacementChars]);
    }
    dq.push([]);
    dq.push(['Unparsed lines']);
    dq.push(['session_label', 'source_file', 'line_number', 'reason', 'text']);
    let anyUn = false;
    for (const s of S) for (const u of s.parsed.unparsed) { anyUn = true; dq.push([s.label, s.name, u.line, u.reason, u.text]); }
    if (!anyUn) dq.push(['(none)']);
    dq.push([]);
    dq.push(['Warnings (lines kept, but worth a look)']);
    dq.push(['session_label', 'source_file', 'line_number', 'warning']);
    let anyW = false;
    for (const s of S) {
      const w = s.parsed.warnings;
      for (const n of w.untabbed) { anyW = true; dq.push([s.label, s.name, n, 'Continuation line without a leading tab (kept with the message above)']); }
      for (const a of w.ambiguous) { anyW = true; dq.push([s.label, s.name, a.line, 'Header has more than one " to ": ' + a.note]); }
      for (const n of w.unknownRecipient) { anyW = true; dq.push([s.label, s.name, n, 'Recipient phrase not recognised (recipient type = unknown)']); }
      for (const n of w.midnight) { anyW = true; dq.push([s.label, s.name, n, 'Time jumped back more than 6 hours — moved to the next date']); }
      for (const n of w.backwards) { anyW = true; dq.push([s.label, s.name, n, 'Time is earlier than the previous message']); }
    }
    for (const a of analysis.ambiguousExplicit) { anyW = true; dq.push([a.session, '', a.line, '"Replying to" quote matches messages from ' + a.candidates + ' customers — not counted as a reply']); }
    if (!anyW) dq.push(['(none)']);
    dq.push([]);
    dq.push(['Display names merged (differ only in case, spacing, emoji or role suffix)']);
    dq.push(['merged_key', 'names_seen']);
    if (analysis.staff.variants.length) for (const v of analysis.staff.variants) dq.push([v.norm, v.names.join(' | ')]);
    else dq.push(['(none)']);
    T.Data_Quality = dq;

    return T;
  }

  /* =====================================================================
   * 8. CSV
   * ===================================================================== */

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s;
    if (typeof v === 'number') s = Number.isFinite(v) ? String(v) : '';
    else {
      s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // formula-injection guard
    }
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(aoa) {
    return '﻿' + aoa.map(row => (row || []).map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  function exportBaseName(analysis, date) {
    const labels = sessionLabels(analysis).map(l => String(l).trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')).filter(Boolean);
    return 'zoom-chat-analysis_' + (labels.join('_') || 'session') + '_' + (date || todayIso());
  }

  /* =====================================================================
   * 9. Public core API
   * ===================================================================== */

  const Core = {
    VERSION, TOOL_NAME, OTHER, NQ, NQ_ORDER, DEFAULT_CATEGORIES, DEFAULT_QUESTION_WORDS, DEFAULT_REQUEST_WORDS,
    BURST_MIN_CUSTOMERS, BURST_WINDOW_SEC,
    normalizeText, normalizeName, splitLines, parseTime, fmtClock, fmtDuration, dateFromFilename, labelFromFilename,
    parseHeaderLine, parseFile, detectFormat, countLinesInRecords, compileKeyword, keywordMatches, compileCategories,
    matchCategories, classifyMessage, smallTalkType, analyze, buildTables, csvCell, toCSV, exportBaseName, hashText, cyrb53,
    levenshtein, median, firstNameKey, queryLogHeader, queryLogRow, todayIso,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  root.ZCA = Core;

  if (typeof document === 'undefined') return;

  /* =====================================================================
   * 10. User interface
   * ===================================================================== */

  const LS_KEY = 'zca.settings.v1';
  const PAGE_SIZE = 50;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtN = n => (n == null || n === '' ? '—' : Number(n).toLocaleString());
  let uid = 0;
  const newId = () => 'f' + (++uid) + '-' + Date.now().toString(36);

  function defaultSettings() {
    return {
      categories: DEFAULT_CATEGORIES.map((c, i) => ({ id: 'd' + i, name: c.name, keywords: c.keywords.slice() })),
      questionWords: DEFAULT_QUESTION_WORDS.slice(),
      staffText: '',
      replyWindowMin: 30,
      collapseRepeats: true,
      repeatWindowMin: 5,
      theme: '',
    };
  }
  function validCategories(list) {
    return Array.isArray(list) && list.every(c => c && typeof c.name === 'string' && Array.isArray(c.keywords) && c.keywords.every(k => typeof k === 'string'));
  }
  function loadSettings() {
    const d = defaultSettings();
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!s || typeof s !== 'object') return d;
      if (validCategories(s.categories)) d.categories = s.categories.map((c, i) => ({ id: 'u' + i, name: c.name, keywords: c.keywords.slice() }));
      if (Array.isArray(s.questionWords)) d.questionWords = s.questionWords.filter(w => typeof w === 'string');
      if (typeof s.staffText === 'string') d.staffText = s.staffText;
      if (isFinite(s.replyWindowMin) && s.replyWindowMin > 0) d.replyWindowMin = +s.replyWindowMin;
      if (typeof s.collapseRepeats === 'boolean') d.collapseRepeats = s.collapseRepeats;
      if (isFinite(s.repeatWindowMin) && s.repeatWindowMin > 0) d.repeatWindowMin = +s.repeatWindowMin;
      if (s.theme === 'light' || s.theme === 'dark') d.theme = s.theme;
    } catch (e) { /* storage unavailable or corrupt: use defaults */ }
    return d;
  }
  function saveSettings() {
    try {
      const s = state.settings;
      localStorage.setItem(LS_KEY, JSON.stringify({
        categories: s.categories.map(c => ({ name: c.name, keywords: c.keywords })),
        questionWords: s.questionWords, staffText: s.staffText, replyWindowMin: s.replyWindowMin,
        collapseRepeats: s.collapseRepeats, repeatWindowMin: s.repeatWindowMin, theme: s.theme,
      }));
    } catch (e) { /* ignore */ }
  }

  const state = {
    files: [],
    settings: null,
    uncheckedDetected: new Set(), // chat-derived, kept in memory only
    analysis: null,
    libs: { xlsx: false, zip: false },
    view: { scope: 'all', tables: {}, log: { session: 'all', category: 'all', type: 'all', replied: 'all', staff: 'all', q: '' } },
  };
  const tableRegistry = {};
  let analysisTimer = 0;

  function scheduleAnalysis(delay) {
    clearTimeout(analysisTimer);
    analysisTimer = setTimeout(runAnalysis, delay == null ? 150 : delay);
  }

  function runAnalysis() {
    const s = state.settings;
    if (!state.files.length) { state.analysis = null; renderStaffPanels(); renderResults(); updateCategoryCounts(); return; }
    const t0 = performance.now();
    try {
      state.analysis = analyze({
        files: state.files.map(f => ({ id: f.id, name: f.name, label: f.label, date: f.date, startTime: f.startTime, timeMode: f.timeMode, parsed: f.parsed })),
        staffNames: s.staffText.split(/\r?\n/),
        uncheckedDetected: state.uncheckedDetected,
        categories: s.categories,
        questionWords: s.questionWords,
        replyWindowMin: s.replyWindowMin,
        collapseRepeats: s.collapseRepeats,
        repeatWindowMin: s.repeatWindowMin,
      });
      state.analysis.ms = Math.round(performance.now() - t0);
    } catch (e) {
      console.error(e);
      state.analysis = null;
      $('#results').innerHTML = '<div class="banner banner-error" role="alert"><strong>Analysis failed:</strong> ' + esc(e.message) + '</div>';
      return;
    }
    if (state.view.scope !== 'all' && !state.files.some(f => f.id === state.view.scope)) state.view.scope = 'all';
    renderStaffPanels();
    updateCategoryCounts();
    renderResults();
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    const t = state.settings.theme;
    const dark = t ? t === 'dark' : (root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const b = $('#themeToggle');
    if (b) { b.setAttribute('aria-pressed', dark ? 'true' : 'false'); b.textContent = dark ? 'Light mode' : 'Dark mode'; }
  }

  /* ---------- library availability ---------- */
  function checkLibs() {
    state.libs.xlsx = typeof root.XLSX !== 'undefined' && !!root.XLSX.utils;
    state.libs.zip = typeof root.JSZip !== 'undefined';
    const msgs = [];
    if (!state.libs.xlsx) msgs.push('Excel (.xlsx) export is unavailable because the SheetJS library could not be loaded from its CDN. CSV export still works.');
    if (!state.libs.zip) msgs.push('"Download all CSVs (.zip)" is unavailable because the JSZip library could not be loaded. You can still download each CSV on its own.');
    const n = $('#libNotice');
    if (msgs.length) { n.hidden = false; n.innerHTML = msgs.map(m => '<p>' + esc(m) + '</p>').join(''); }
    else n.hidden = true;
  }

  /* ---------- files ---------- */
  async function readFileText(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
    if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    return new TextDecoder('utf-8').decode(buf);
  }

  function relabel() {
    state.files.forEach((f, i) => { if (f.labelSource === 'order') f.label = 'Day ' + (i + 1); });
  }

  async function handleFiles(fileList) {
    const notices = [];
    const list = Array.from(fileList || []);
    for (const file of list) {
      if (!/\.txt$/i.test(file.name) && file.type !== 'text/plain') { notices.push({ type: 'warn', text: file.name + ' was skipped: only .txt files exported with Zoom "Save Chat" are supported.' }); continue; }
      try {
        const text = await readFileText(file);
        const hash = await hashText(text);
        const dup = state.files.find(f => f.hash === hash);
        if (dup) { notices.push({ type: 'warn', text: file.name + ' has exactly the same content as ' + dup.name + ' (' + dup.label + '), so it was not added again. Nothing was double-counted.' }); continue; }
        const parsed = parseFile(text);
        const fromName = labelFromFilename(file.name);
        const nameDate = dateFromFilename(file.name);
        let date = nameDate, dateSource = 'filename';
        if (parsed.firstDate) { date = parsed.firstDate; dateSource = 'the dates inside the chat file'; }
        if (!date && file.lastModified) {
          const d = new Date(file.lastModified);
          date = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
          dateSource = 'file saved date — please check';
        }
        const firstClock = parsed.records.length && parsed.timeMode === 'clock' && parsed.records[0].secs != null ? fmtClock(parsed.records[0].secs).slice(0, 5) : '';
        state.files.push({
          id: newId(), name: file.name, size: file.size, hash, parsed,
          label: fromName || 'Day ' + (state.files.length + 1), labelSource: fromName ? 'filename' : 'order',
          date, dateSource, startTime: '', firstClock, timeMode: parsed.timeMode,
        });
        if (!parsed.records.length) notices.push({ type: 'error', text: file.name + ': no Zoom chat messages were recognised. All ' + parsed.unparsed.length + ' non-blank lines are listed as unparsed in Data quality.' });
      } catch (e) {
        notices.push({ type: 'error', text: file.name + ' could not be read: ' + e.message });
      }
    }
    relabel();
    renderUploadNotices(notices);
    renderFileList();
    scheduleAnalysis(0);
  }

  function renderUploadNotices(notices) {
    $('#uploadNotices').innerHTML = notices.map(n => '<div class="banner banner-' + (n.type === 'error' ? 'error' : 'warn') + '" role="status">' + esc(n.text) + '</div>').join('');
  }

  function renderFileList() {
    const el = $('#fileList');
    if (!state.files.length) {
      el.innerHTML = '<p class="empty">No files yet. Add one file for a single session, or one file per day (2-day, 4-day…) — they will be analysed per day and merged.</p>';
      updateStepper();
      return;
    }
    const labels = state.files.map(f => f.label.trim().toLowerCase());
    el.innerHTML = state.files.map((f, i) => {
      const p = f.parsed;
      const dupLabel = labels.indexOf(f.label.trim().toLowerCase()) !== i || labels.lastIndexOf(f.label.trim().toLowerCase()) !== i;
      return '<article class="file-card" data-id="' + f.id + '">'
        + '<div class="file-card-head"><div class="file-order">' + (i + 1) + '</div><div class="file-title"><h3 title="' + esc(f.name) + '">' + esc(f.name) + '</h3>'
        + '<p class="muted small">' + esc(p.formatLabel) + ' · ' + (f.size / 1024).toFixed(0) + ' KB</p></div>'
        + '<div class="file-actions">'
        + '<button class="btn btn-icon" data-act="up" aria-label="Move ' + esc(f.name) + ' up"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
        + '<button class="btn btn-icon" data-act="down" aria-label="Move ' + esc(f.name) + ' down"' + (i === state.files.length - 1 ? ' disabled' : '') + '>↓</button>'
        + '<button class="btn btn-icon btn-danger-ghost" data-act="remove" aria-label="Remove ' + esc(f.name) + '">✕</button></div></div>'
        + '<dl class="file-stats"><div><dt>Messages</dt><dd>' + fmtN(p.records.length) + '</dd></div><div><dt>Lines</dt><dd>' + fmtN(p.totalLines) + '</dd></div>'
        + '<div><dt>Unparsed lines</dt><dd class="' + (p.unparsed.length ? 'text-warn' : '') + '">' + fmtN(p.unparsed.length) + '</dd></div>'
        + '<div><dt>Time range</dt><dd>' + esc(p.records.length ? p.records[0].timeRaw + ' – ' + p.records[p.records.length - 1].timeRaw : '—') + '</dd></div></dl>'
        + '<div class="file-fields">'
        + '<label>Session label<input type="text" data-field="label" value="' + esc(f.label) + '" maxlength="40"></label>'
        + '<label>Session date<input type="date" data-field="date" value="' + esc(f.date) + '"><span class="hint">' + esc(f.date ? 'From ' + f.dateSource : 'Enter the date from your Zoom report') + '</span></label>'
        + '<label>Start time<input type="time" data-field="startTime" value="' + esc(f.startTime) + '"><span class="hint">' + esc(f.firstClock ? 'First message at ' + f.firstClock + '. Optional; used for "minutes from start".' : 'Optional; needed to turn elapsed times into clock times.') + '</span></label>'
        + '<label>Timestamps<select data-field="timeMode"><option value="clock"' + (f.timeMode === 'clock' ? ' selected' : '') + '>Clock time</option><option value="elapsed"' + (f.timeMode === 'elapsed' ? ' selected' : '') + '>Elapsed since start</option></select>'
        + (p.timeModeNote ? '<span class="hint">' + esc(p.timeModeNote) + '</span>' : '') + '</label>'
        + '</div>'
        + (dupLabel ? '<p class="text-warn small">Two files have the same label. Give each session a different label so the per-session columns can be told apart.</p>' : '')
        + '</article>';
    }).join('');
    updateStepper();
  }

  function onFileListEvent(e) {
    const card = e.target.closest('.file-card');
    if (!card) return;
    const idx = state.files.findIndex(f => f.id === card.dataset.id);
    if (idx < 0) return;
    const f = state.files[idx];
    const act = e.target.closest('[data-act]');
    if (e.type === 'click' && act) {
      const a = act.dataset.act;
      if (a === 'remove') state.files.splice(idx, 1);
      if (a === 'up' && idx > 0) [state.files[idx - 1], state.files[idx]] = [state.files[idx], state.files[idx - 1]];
      if (a === 'down' && idx < state.files.length - 1) [state.files[idx + 1], state.files[idx]] = [state.files[idx], state.files[idx + 1]];
      relabel();
      renderFileList();
      scheduleAnalysis(0);
      return;
    }
    const field = e.target.dataset && e.target.dataset.field;
    if (!field) return;
    if (field === 'label') { f.label = e.target.value || 'Session ' + (idx + 1); f.labelSource = 'user'; }
    else f[field] = e.target.value;
    if (e.type === 'change' && field === 'label') renderFileList();
    scheduleAnalysis(300);
  }

  /* ---------- staff panels ---------- */
  function renderStaffPanels() {
    const a = state.analysis;
    const modeEl = $('#modeIndicator');
    const entered = state.settings.staffText.split(/\r?\n/).some(l => l.trim());
    modeEl.innerHTML = entered
      ? '<span class="pill pill-accent">Mode 2</span> Query + reply analysis — replies are matched to the staff below.'
      : '<span class="pill">Mode 1</span> Query analysis only — no staff names entered. Likely staff are detected from who they messaged.';
    const match = $('#staffMatch');
    const det = $('#detectedStaff');
    if (!a) {
      match.innerHTML = entered ? '<p class="muted small">Upload a file to check these names against the chat.</p>' : '';
      det.innerHTML = '<p class="empty">Upload a file to see who looks like staff.</p>';
      return;
    }
    const st = a.staff;
    match.innerHTML = st.entered.length ? '<ul class="name-checks">' + st.entered.map(e => e.found
      ? '<li class="ok"><span class="dot dot-ok" aria-hidden="true"></span><strong>' + esc(e.name) + '</strong> — found, ' + fmtN(e.messages) + ' message' + (e.messages === 1 ? '' : 's') + (e.perSession.length > 1 || a.sessions.length > 1 ? ' <span class="muted">(' + e.perSession.map(p => esc(p[0]) + ': ' + fmtN(p[1])).join(', ') + ')</span>' : '') + '</li>'
      : '<li class="bad"><span class="dot dot-bad" aria-hidden="true"></span><strong>' + esc(e.name) + '</strong> — never appears in the chat (typo?)'
        + (e.suggestions.length ? ' Did you mean: ' + e.suggestions.map(sg => '<button class="link-btn" data-use-name="' + esc(sg) + '" data-replace="' + esc(e.name) + '">' + esc(sg) + '</button>').join(', ') + '?' : '') + '</li>').join('') + '</ul>' : '';

    let html = '';
    if (st.detected.length) {
      html += '<p class="small muted">' + (a.mode === 1
        ? 'Attendees can only message Hosts and panelists, so anyone below sent at least one message attendees cannot send. Ticked senders are excluded from customer counts. Untick anyone who is really a customer.'
        : 'These senders behave like staff. Names in your list are always staff. Ticked extra names are also treated as staff (so they are not counted as customers), and their replies are credited to them.') + '</p>';
      html += '<ul class="detected-list">' + st.detected.map(d => '<li><label class="check"><input type="checkbox" data-detected="' + esc(d.norm) + '"' + (d.checked || d.inList ? ' checked' : '') + (d.inList ? ' disabled' : '') + '> <span><strong>' + esc(d.displayName) + '</strong>'
        + (d.inList ? ' <span class="pill pill-accent">in your list</span>' : '') + '<br><span class="muted small">' + esc(d.evidence.join(' · ')) + ' · ' + fmtN(d.messages) + ' messages in total</span></span></label>'
        + (a.mode === 2 && !d.inList ? '<button class="btn btn-small" data-add-staff="' + esc(d.displayName) + '">Add to list</button>' : '') + '</li>').join('') + '</ul>';
    } else html += '<p class="empty">No likely staff detected — every sender only wrote to Hosts and panelists.</p>';
    if (st.bots.length) html += '<p class="small"><strong>Bots / notetakers excluded:</strong> ' + st.bots.map(b => esc(b.displayName) + ' (' + fmtN(b.messages) + ')').join(', ') + '</p>';
    det.innerHTML = html;
  }

  /* ---------- category editor ---------- */
  function renderCategoryEditor() {
    const el = $('#categoryEditor');
    const cats = state.settings.categories;
    el.innerHTML = cats.map((c, i) => '<div class="cat-row" data-cat="' + esc(c.id) + '">'
      + '<div class="cat-prio" title="Priority">' + (i + 1) + '</div>'
      + '<div class="cat-main"><label class="sr-label">Category name<input type="text" class="cat-name" value="' + esc(c.name) + '" aria-label="Category ' + (i + 1) + ' name"></label>'
      + '<label class="sr-label">Keywords<textarea class="cat-kw" rows="2" aria-label="Keywords for ' + esc(c.name) + '">' + esc(c.keywords.join(', ')) + '</textarea></label></div>'
      + '<div class="cat-side"><span class="cat-count" data-count-for="' + esc(c.id) + '">—</span>'
      + '<div class="cat-actions"><button class="btn btn-icon" data-cat-act="up" aria-label="Raise priority of ' + esc(c.name) + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
      + '<button class="btn btn-icon" data-cat-act="down" aria-label="Lower priority of ' + esc(c.name) + '"' + (i === cats.length - 1 ? ' disabled' : '') + '>↓</button>'
      + '<button class="btn btn-icon btn-danger-ghost" data-cat-act="delete" aria-label="Delete ' + esc(c.name) + '">✕</button></div></div></div>').join('')
      + '<div class="cat-row cat-row-fixed"><div class="cat-prio">—</div><div class="cat-main"><strong>' + esc(OTHER) + '</strong><p class="muted small">Fallback for queries (a "?" or a question word) that match no category. Cannot be deleted.</p></div><div class="cat-side"><span class="cat-count" data-count-for="__other">—</span></div></div>';
    $('#questionWords').value = state.settings.questionWords.join(', ');
    updateCategoryCounts();
  }
  function updateCategoryCounts() {
    const a = state.analysis;
    $$('[data-count-for]').forEach(el => {
      if (!a) { el.textContent = '—'; return; }
      const all = a.agg.get('all');
      let name;
      if (el.dataset.countFor === '__other') name = OTHER;
      else { const i = state.settings.categories.findIndex(c => c.id === el.dataset.countFor); name = i >= 0 ? a.cats[i] && a.cats[i].name : null; }
      const n = name ? all.categoryCounts.get(name) || 0 : 0;
      el.textContent = fmtN(n) + ' quer' + (n === 1 ? 'y' : 'ies');
    });
  }
  function parseKeywordList(s) { return s.split(/[,\n]/).map(x => x.trim()).filter(Boolean); }

  function onCategoryEvent(e) {
    const row = e.target.closest('.cat-row');
    if (!row || !row.dataset.cat) return;
    const cats = state.settings.categories;
    const i = cats.findIndex(c => c.id === row.dataset.cat);
    if (i < 0) return;
    const act = e.target.closest('[data-cat-act]');
    if (e.type === 'click' && act) {
      const a = act.dataset.catAct;
      if (a === 'delete') { if (!confirm('Delete the category "' + cats[i].name + '"? Its queries will move to the next matching category or to ' + OTHER + '.')) return; cats.splice(i, 1); }
      if (a === 'up' && i > 0) [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
      if (a === 'down' && i < cats.length - 1) [cats[i + 1], cats[i]] = [cats[i], cats[i + 1]];
      saveSettings(); renderCategoryEditor(); scheduleAnalysis(0);
      return;
    }
    if (e.type !== 'input') return;
    if (e.target.classList.contains('cat-name')) cats[i].name = e.target.value;
    if (e.target.classList.contains('cat-kw')) cats[i].keywords = parseKeywordList(e.target.value);
    saveSettings(); scheduleAnalysis(350);
  }

  function addCategory() {
    state.settings.categories.push({ id: 'n' + Date.now().toString(36), name: 'New category', keywords: [] });
    saveSettings(); renderCategoryEditor();
    const rows = $$('.cat-row[data-cat] .cat-name');
    if (rows.length) { rows[rows.length - 1].focus(); rows[rows.length - 1].select(); }
    scheduleAnalysis(0);
  }

  function exportCategories() {
    const data = { type: 'zoom-chat-analyser-categories', version: 1, categories: state.settings.categories.map(c => ({ name: c.name, keywords: c.keywords })), questionWords: state.settings.questionWords };
    download('zoom-chat-analyser-categories.json', new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  }
  async function importCategories(file) {
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data) ? data : data.categories;
      if (!validCategories(list) || !list.length) throw new Error('expected {"categories":[{"name":"…","keywords":["…"]}]}');
      state.settings.categories = list.map((c, i) => ({ id: 'i' + i + Date.now().toString(36), name: c.name, keywords: c.keywords.slice() }));
      if (Array.isArray(data.questionWords)) state.settings.questionWords = data.questionWords.filter(w => typeof w === 'string');
      saveSettings(); renderCategoryEditor(); scheduleAnalysis(0);
      $('#categoryNotice').innerHTML = '<div class="banner banner-ok" role="status">Imported ' + list.length + ' categories.</div>';
    } catch (e) {
      $('#categoryNotice').innerHTML = '<div class="banner banner-error" role="alert">Could not import that file: ' + esc(e.message) + '</div>';
    }
  }

  /* ---------- generic table ---------- */
  function tableState(id, defSort, defDir) {
    if (!state.view.tables[id]) state.view.tables[id] = { sort: defSort || null, dir: defDir || 'asc', page: 1 };
    return state.view.tables[id];
  }
  /**
   * cfg = { id, columns: [{key, label, num, value(row), html(row)}], rows, pageSize, defaultSort, defaultDir, caption, csv: () => aoa, empty }
   */
  function tableHtml(cfg) {
    tableRegistry[cfg.id] = cfg;
    const ts = tableState(cfg.id, cfg.defaultSort, cfg.defaultDir);
    let rows = cfg.rows;
    if (ts.sort) {
      const col = cfg.columns.find(c => c.key === ts.sort);
      if (col) {
        const v = col.sortValue || col.value;
        const dir = ts.dir === 'desc' ? -1 : 1;
        rows = rows.slice().sort((a, b) => {
          const x = v(a), y = v(b);
          if (x === y) return 0;
          if (x === '' || x == null) return 1;
          if (y === '' || y == null) return -1;
          return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
        });
      }
    }
    cfg.sortedRows = rows;
    const size = cfg.pageSize || PAGE_SIZE;
    const pages = Math.max(1, Math.ceil(rows.length / size));
    if (ts.page > pages) ts.page = pages;
    const start = (ts.page - 1) * size;
    const pageRows = rows.slice(start, start + size);
    let h = '<div class="table-scroll"><table class="data"' + (cfg.caption ? ' aria-label="' + esc(cfg.caption) + '"' : '') + '><thead><tr>';
    for (const c of cfg.columns) {
      const sorted = ts.sort === c.key;
      const aria = sorted ? (ts.dir === 'asc' ? 'ascending' : 'descending') : 'none';
      h += '<th scope="col" class="' + (c.num ? 'num' : '') + '" aria-sort="' + aria + '">'
        + (c.noSort ? esc(c.label) : '<button class="th-sort" data-table="' + cfg.id + '" data-sort="' + esc(c.key) + '">' + esc(c.label) + '<span class="sort-ind" aria-hidden="true">' + (sorted ? (ts.dir === 'asc' ? '▲' : '▼') : '') + '</span></button>') + '</th>';
    }
    h += '</tr></thead><tbody>';
    if (!pageRows.length) h += '<tr><td colspan="' + cfg.columns.length + '" class="empty-cell">' + esc(cfg.empty || 'Nothing to show.') + '</td></tr>';
    for (const r of pageRows) {
      h += '<tr' + (cfg.rowClass ? ' class="' + cfg.rowClass(r) + '"' : '') + '>';
      for (const c of cfg.columns) h += '<td class="' + (c.num ? 'num' : '') + (c.cls ? ' ' + c.cls : '') + '">' + (c.html ? c.html(r) : esc(c.value(r))) + '</td>';
      h += '</tr>';
    }
    h += '</tbody></table></div>';
    h += '<div class="pager"><span class="muted small">' + (rows.length ? fmtN(start + 1) + '–' + fmtN(Math.min(start + size, rows.length)) + ' of ' + fmtN(rows.length) : '0 rows') + '</span>';
    if (pages > 1) {
      h += '<span class="pager-btns"><button class="btn btn-small" data-table="' + cfg.id + '" data-page="1"' + (ts.page === 1 ? ' disabled' : '') + ' aria-label="First page">«</button>'
        + '<button class="btn btn-small" data-table="' + cfg.id + '" data-page="' + (ts.page - 1) + '"' + (ts.page === 1 ? ' disabled' : '') + '>Previous</button>'
        + '<span class="small">Page ' + ts.page + ' of ' + pages + '</span>'
        + '<button class="btn btn-small" data-table="' + cfg.id + '" data-page="' + (ts.page + 1) + '"' + (ts.page === pages ? ' disabled' : '') + '>Next</button>'
        + '<button class="btn btn-small" data-table="' + cfg.id + '" data-page="' + pages + '"' + (ts.page === pages ? ' disabled' : '') + ' aria-label="Last page">»</button></span>';
    }
    h += '</div>';
    return h;
  }
  function rerenderTable(id) {
    const cfg = id === 'log' && state.analysis ? logCfg() : tableRegistry[id];
    const box = document.getElementById('tbl-' + id);
    if (cfg && box) box.innerHTML = tableHtml(cfg);
  }
  function tableCard(cfg, title, intro, extraHead) {
    return '<section class="card result-card" aria-labelledby="h-tbl-' + cfg.id + '"><div class="card-head"><h3 id="h-tbl-' + cfg.id + '">' + esc(title) + '</h3><div class="card-tools">' + (extraHead || '')
      + '<button class="btn btn-small" data-csv="' + cfg.id + '">CSV</button></div></div>' + (intro ? '<p class="muted small">' + intro + '</p>' : '')
      + '<div id="tbl-' + cfg.id + '">' + tableHtml(cfg) + '</div></section>';
  }
  function tableToAoa(cfg) {
    if (cfg.csv) return cfg.csv();
    const rows = cfg.sortedRows || cfg.rows;
    return [cfg.columns.map(c => c.label)].concat(rows.map(r => cfg.columns.map(c => { const v = c.value(r); return v == null ? '' : v; })));
  }

  /* ---------- results ---------- */
  function scopeAgg() { return state.analysis.agg.get(state.view.scope) || state.analysis.agg.get('all'); }
  function scopeSessions() { const a = state.analysis; return state.view.scope === 'all' ? a.sessions : a.sessions.filter(s => s.id === state.view.scope); }
  function scopeLabel() { const a = state.analysis; if (state.view.scope === 'all') return a.sessions.length > 1 ? 'All sessions (merged)' : a.sessions[0].label; const s = a.sessions.find(x => x.id === state.view.scope); return s ? s.label : ''; }

  function renderResults() {
    const el = $('#results');
    const a = state.analysis;
    updateStepper();
    if (!a) {
      el.innerHTML = '<div class="empty-state"><h3>No results yet</h3><p>Upload at least one Zoom saved-chat .txt file in step 1. Results appear here straight away and update when you change staff names or categories.</p></div>';
      return;
    }
    const ag = scopeAgg();
    const mode = a.mode;
    const failing = a.checks.filter(c => !c.ok);
    let h = '';
    if (failing.length) {
      h += '<div class="banner banner-error" role="alert"><strong>Reconciliation check failed — do not trust these numbers until this is fixed.</strong><ul>' + failing.map(c => '<li>' + esc(c.scope) + ': ' + esc(c.name) + ' (' + esc(c.detail) + ')</li>').join('') + '</ul></div>';
    } else {
      h += '<details class="banner banner-ok"><summary>All ' + a.checks.length + ' reconciliation checks passed. Show details</summary><ul class="small">' + a.checks.map(c => '<li>' + esc(c.scope) + ' — ' + esc(c.name) + ': ' + esc(c.detail) + '</li>').join('') + '</ul></details>';
    }

    // toolbar
    h += '<div class="results-toolbar"><label class="scope-select">Showing<select id="scopeSelect">'
      + (a.sessions.length > 1 ? '<option value="all"' + (state.view.scope === 'all' ? ' selected' : '') + '>All sessions (merged)</option>' : '<option value="all">' + esc(a.sessions[0].label) + '</option>')
      + (a.sessions.length > 1 ? a.sessions.map(s => '<option value="' + s.id + '"' + (state.view.scope === s.id ? ' selected' : '') + '>' + esc(s.label) + (s.date ? ' · ' + esc(s.date) : '') + '</option>').join('') : '')
      + '</select></label><div class="export-btns">'
      + '<button class="btn btn-primary" id="btnXlsx"' + (state.libs.xlsx ? '' : ' disabled title="SheetJS could not be loaded"') + '>Download Excel (.xlsx)</button>'
      + '<button class="btn" id="btnZip"' + (state.libs.zip ? '' : ' disabled title="JSZip could not be loaded"') + '>Download all CSVs (.zip)</button></div></div>';
    h += '<p class="muted small">One merged report: every sheet covers all ' + a.sessions.length + ' session' + (a.sessions.length > 1 ? 's' : '') + ' (per-session columns or a session column). Mode ' + mode + '. Analysed in ' + a.ms + ' ms.</p>';

    // KPIs
    const kpi = (label, value, sub, cls) => '<div class="kpi ' + (cls || '') + '"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + value + '</div>' + (sub ? '<div class="kpi-sub">' + sub + '</div>' : '') + '</div>';
    h += '<div class="kpis' + (mode === 2 ? ' kpis-6' : '') + '">'
      + kpi('Customer messages', fmtN(ag.customerMessages), fmtN(ag.uniqueCustomers) + ' customers wrote')
      + kpi('Queries', fmtN(ag.queries), pct(ag.queries, ag.customerMessages) + '% of messages' + (ag.repeats ? ' · ' + fmtN(ag.repeats) + ' repeats collapsed' : ''))
      + kpi('Unique customers asking', fmtN(ag.uniqueAskers), '');
    if (mode === 2) {
      h += kpi('Queries replied', pct(ag.replied, ag.queries) + '%', fmtN(ag.replied) + ' of ' + fmtN(ag.queries), 'kpi-ok')
        + kpi('Median response time', fmtDuration(ag.medianResponse), 'average ' + fmtDuration(ag.avgResponse))
        + kpi('No reply found', fmtN(ag.unanswered), pct(ag.unanswered, ag.queries) + '% of queries', ag.unanswered ? 'kpi-bad' : '');
    }
    h += '</div>';

    // exclusions
    const st = a.staff;
    const staffEx = st.entered.filter(e => e.found).map(e => e.displayName).concat(st.detected.filter(d => d.checked && !d.inList).map(d => d.displayName + ' (detected)'));
    h += '<div class="banner banner-info"><strong>Excluded from customer counts:</strong> '
      + (staffEx.length ? fmtN(staffEx.length) + ' staff — ' + staffEx.map(esc).join(', ') : 'no staff')
      + (st.bots.length ? '; ' + st.bots.length + ' bot' + (st.bots.length > 1 ? 's' : '') + ' — ' + st.bots.map(b => esc(b.displayName)).join(', ') : '')
      + '. ' + fmtN(ag.staffRecords) + ' staff and ' + fmtN(ag.systemRecords) + ' system records in this view. <a href="#step-staff">Review in step 2</a>.'
      + (st.entered.some(e => !e.found) ? '<br><strong class="text-bad">Staff names not found in chat:</strong> ' + st.entered.filter(e => !e.found).map(e => esc(e.name)).join(', ') : '') + '</div>';

    // category chart + non-query
    h += '<div class="grid-2">';
    h += '<section class="card result-card" aria-labelledby="h-cat"><div class="card-head"><h3 id="h-cat">Query types — ' + esc(scopeLabel()) + '</h3><div class="card-tools"><button class="btn btn-small" data-csv-sheet="Category_Breakdown">CSV</button></div></div>' + categoryChart(ag, a.catNames) + '</section>';
    h += '<section class="card result-card" aria-labelledby="h-nq"><div class="card-head"><h3 id="h-nq">Non-query messages</h3></div><p class="muted small">Kept so the totals add up: customer messages = queries + non-queries.</p>' + nonQueryTable(ag) + '</section>';
    h += '</div>';

    // comparison
    if (a.sessions.length > 1) h += comparisonCard(a);

    // timeline
    h += timelineCard(a);

    // staff + unanswered
    if (mode === 2) {
      h += tableCard(staffTableCfg(ag), 'Staff performance — ' + scopeLabel(), 'Queries are credited once, to the first staff member whose reply matched. Broadcasts are messages to Everyone that named no customer with an open query.');
      h += tableCard(unansweredCfg(), 'Unanswered queries — ' + scopeLabel(), 'Queries with no explicit reply, no direct message to the customer and no name mention within ' + a.settings.replyWindowMin + ' minutes.');
    }
    h += tableCard(topCustomersCfg(ag), 'Top askers — ' + scopeLabel(), 'Customers are matched by display name (case and spaces ignored) — display names are not unique IDs.');
    h += uncategorisedCard(ag);
    h += queryLogCard(a);
    h += dataQualityCard(a);
    h += exportsCard(a);
    h += rulesCard(a);
    el.innerHTML = h;
  }

  function categoryChart(ag, catNames) {
    const rows = catNames.map(n => ({ name: n, n: ag.categoryCounts.get(n) || 0 })).sort((x, y) => y.n - x.n || catNames.indexOf(x.name) - catNames.indexOf(y.name));
    const max = Math.max(1, ...rows.map(r => r.n));
    if (!ag.queries) return '<p class="empty">No queries in this view.</p>';
    return '<div class="bars" role="list">' + rows.map(r => '<div class="bar-row" role="listitem"><span class="bar-label">' + esc(r.name) + '</span>'
      + '<svg class="bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="bar-bg" x="0" y="0" width="100" height="10"></rect><rect class="bar-fill' + (r.name === OTHER ? ' bar-muted' : '') + '" x="0" y="0" width="' + (r.n / max * 100).toFixed(2) + '" height="10"></rect></svg>'
      + '<span class="bar-num">' + fmtN(r.n) + '</span><span class="bar-pct">' + pct(r.n, ag.queries) + '%</span></div>').join('') + '</div>';
  }
  function nonQueryTable(ag) {
    return '<table class="data compact"><thead><tr><th scope="col">Type</th><th scope="col" class="num">Count</th><th scope="col" class="num">% of messages</th></tr></thead><tbody>'
      + NQ_ORDER.map(n => '<tr><td>' + esc(n) + '</td><td class="num">' + fmtN(ag.nonQueryCounts.get(n) || 0) + '</td><td class="num">' + pct(ag.nonQueryCounts.get(n) || 0, ag.customerMessages) + '%</td></tr>').join('')
      + '<tr class="total"><td>Total non-queries</td><td class="num">' + fmtN(ag.nonQueries) + '</td><td class="num">' + pct(ag.nonQueries, ag.customerMessages) + '%</td></tr></tbody></table>';
  }
  function comparisonCard(a) {
    const all = a.agg.get('all');
    let h = '<section class="card result-card" aria-labelledby="h-cmp"><div class="card-head"><h3 id="h-cmp">Per-session comparison</h3><div class="card-tools"><button class="btn btn-small" data-csv-sheet="Category_Breakdown">CSV</button></div></div><div class="table-scroll"><table class="data compact"><thead><tr><th scope="col">Category</th>';
    for (const s of a.sessions) h += '<th scope="col" class="num">' + esc(s.label) + '</th>';
    h += '<th scope="col" class="num">All sessions</th></tr></thead><tbody>';
    for (const n of a.catNames) {
      h += '<tr><td>' + esc(n) + '</td>';
      for (const s of a.sessions) { const g = a.agg.get(s.id); const c = g.categoryCounts.get(n) || 0; h += '<td class="num">' + fmtN(c) + ' <span class="muted">(' + pct(c, g.queries) + '%)</span></td>'; }
      const c = all.categoryCounts.get(n) || 0;
      h += '<td class="num"><strong>' + fmtN(c) + '</strong> <span class="muted">(' + pct(c, all.queries) + '%)</span></td></tr>';
    }
    h += '<tr class="total"><td>Total queries</td>' + a.sessions.map(s => '<td class="num">' + fmtN(a.agg.get(s.id).queries) + '</td>').join('') + '<td class="num">' + fmtN(all.queries) + '</td></tr>';
    if (a.mode === 2) h += '<tr><td>% replied</td>' + a.sessions.map(s => { const g = a.agg.get(s.id); return '<td class="num">' + pct(g.replied, g.queries) + '%</td>'; }).join('') + '<td class="num">' + pct(all.replied, all.queries) + '%</td></tr>';
    h += '</tbody></table></div></section>';
    return h;
  }
  function timelineCard(a) {
    const sess = scopeSessions();
    const all = a.agg.get('all');
    let h = '<section class="card result-card" aria-labelledby="h-tl"><div class="card-head"><h3 id="h-tl">Queries over time (5-minute buckets)</h3><div class="card-tools"><button class="btn btn-small" data-csv-sheet="Queries_Over_Time">CSV</button></div></div>';
    for (const tl of all.timeline) {
      if (!sess.includes(tl.session)) continue;
      const s = tl.session, B = tl.buckets;
      if (!B.length) { h += '<p class="empty">' + esc(s.label) + ': no customer messages.</p>'; continue; }
      const max = Math.max(1, ...B.map(b => b.queries));
      const W = 800, H = 150, padL = 34, padR = 14, padB = 22, bw = (W - padL - padR) / B.length;
      const lab = x => (s.timeMode === 'elapsed' && s.startSec == null ? '+' : '') + fmtClock(x).slice(0, 5);
      let svg = '<svg class="timeline" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(s.label + ': queries per 5 minutes') + '">';
      for (let k = 0; k <= 2; k++) { const y = (H - padB) - (H - padB - 8) * k / 2; svg += '<line class="grid" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '"></line><text class="axis" x="' + (padL - 4) + '" y="' + (y + 3) + '" text-anchor="end">' + Math.round(max * k / 2) + '</text>'; }
      B.forEach((b, i) => {
        const x = padL + i * bw, hq = (H - padB - 8) * b.queries / max;
        svg += '<g><title>' + esc(lab(b.start) + '–' + lab(b.start + 300) + ': ' + b.queries + ' queries (' + b.messages + ' customer messages)') + '</title>'
          + '<rect class="tl-hit" x="' + x.toFixed(1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + (H - padB) + '"></rect>'
          + '<rect class="tl-q" x="' + (x + 1).toFixed(1) + '" y="' + (H - padB - hq).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hq.toFixed(1) + '"></rect></g>';
        if ((b.start % 1800 === 0 || i === 0) && x < W - padR - 30) svg += '<text class="axis" x="' + (x + 1).toFixed(1) + '" y="' + (H - 6) + '">' + esc(lab(b.start)) + '</text>';
      });
      if (s.startSec != null) {
        const i = (s.startSec - B[0].start) / 300;
        if (i >= 0 && i <= B.length) { const x = padL + i * bw; svg += '<line class="start-line" x1="' + x + '" x2="' + x + '" y1="4" y2="' + (H - padB) + '"></line><text class="axis start-label" x="' + (x + 3) + '" y="12">start</text>'; }
      }
      svg += '</svg>';
      h += '<div class="timeline-block"><h4>' + esc(s.label) + (s.date ? ' <span class="muted">· ' + esc(s.date) + '</span>' : '') + '</h4>' + svg
        + '<details class="small"><summary>Show as table</summary><div class="table-scroll"><table class="data compact"><thead><tr><th scope="col">From</th><th scope="col">To</th><th scope="col" class="num">Queries</th><th scope="col" class="num">Customer messages</th></tr></thead><tbody>'
        + B.map(b => '<tr><td>' + esc(lab(b.start)) + '</td><td>' + esc(lab(b.start + 300)) + '</td><td class="num">' + b.queries + '</td><td class="num">' + b.messages + '</td></tr>').join('') + '</tbody></table></div></details></div>';
    }
    h += '<p class="legend small"><span class="swatch swatch-q"></span> Queries per 5 minutes. Hover a bar, or open “Show as table”, for exact counts including all customer messages.</p></section>';
    return h;
  }

  function staffTableCfg(ag) {
    return {
      id: 'staff', caption: 'Staff performance', rows: ag.staffRows, defaultSort: 'replied', defaultDir: 'desc', empty: 'No staff messages in this view.',
      columns: [
        { key: 'name', label: 'Staff member', value: r => r.name, html: r => esc(r.name) + (r.inList ? '' : ' <span class="pill">detected</span>') },
        { key: 'replied', label: 'Queries replied', num: true, value: r => r.replied, html: r => fmtN(r.replied) },
        { key: 'customersHelped', label: 'Customers helped', num: true, value: r => r.customersHelped, html: r => fmtN(r.customersHelped) },
        { key: 'medianResponse', label: 'Median response', num: true, value: r => r.medianResponse == null ? '' : Math.round(r.medianResponse), html: r => fmtDuration(r.medianResponse) },
        { key: 'avgResponse', label: 'Average response', num: true, value: r => r.avgResponse == null ? '' : Math.round(r.avgResponse), html: r => fmtDuration(r.avgResponse) },
        { key: 'explicit', label: 'Explicit', num: true, value: r => r.explicit },
        { key: 'direct', label: 'Direct', num: true, value: r => r.direct },
        { key: 'mention', label: 'Mention', num: true, value: r => r.mention },
        { key: 'broadcast', label: 'Broadcasts', num: true, value: r => r.broadcast },
        { key: 'total', label: 'Total messages', num: true, value: r => r.total },
      ],
    };
  }
  function recordsInScope() {
    const a = state.analysis;
    return state.view.scope === 'all' ? a.allRecords : a.allRecords.filter(r => r.fileId === state.view.scope);
  }
  function lineBtn(r) { return '<button class="link-btn mono" data-detail="' + r.fileId + ':' + r.idx + '" aria-label="Show source lines for line ' + r.lineStart + '">L' + r.lineStart + (r.lineEnd > r.lineStart ? '–' + r.lineEnd : '') + '</button>'; }
  function unansweredCfg() {
    const rows = recordsInScope().filter(r => r.role === 'customer' && r.isQuery && !r.reply);
    return {
      id: 'unanswered', caption: 'Unanswered queries', rows, empty: 'Every query in this view has a matched reply.',
      csv: () => buildTables(state.analysis).Unanswered_Queries.filter((row, i) => i === 0 || state.view.scope === 'all' || row[0] === scopeLabel()),
      columns: [
        { key: 'session', label: 'Session', value: r => r.sessionLabel },
        { key: 'line', label: 'Line', value: r => r.lineStart, html: lineBtn, sortValue: r => r.session.index * 1e7 + r.lineStart },
        { key: 'time', label: 'Time', value: r => r.clock, sortValue: r => r.session.index * 1e7 + r.t },
        { key: 'customer', label: 'Customer', value: r => r.sender },
        { key: 'message', label: 'Message', value: r => r.text, cls: 'msg' },
        { key: 'category', label: 'Category', value: r => r.category },
      ],
    };
  }
  function topCustomersCfg(ag) {
    const a = state.analysis;
    const sess = scopeSessions();
    const cols = [
      { key: 'name', label: 'Customer', value: r => r.name, html: r => esc(r.name) + (r.variants.length > 1 ? ' <span class="pill" title="' + esc(r.variants.join(' | ')) + '">' + r.variants.length + ' spellings merged</span>' : '') },
      { key: 'queries', label: 'Queries', num: true, value: r => r.queries },
    ];
    if (sess.length > 1) for (const s of sess) cols.push({ key: 's-' + s.id, label: s.label, num: true, value: r => r.perSession.get(s.id) || 0 });
    cols.push({ key: 'messages', label: 'All messages', num: true, value: r => r.messages });
    if (a.mode === 2) { cols.push({ key: 'replied', label: 'Replied', num: true, value: r => r.replied }); cols.push({ key: 'unanswered', label: 'No reply found', num: true, value: r => r.unanswered }); }
    return { id: 'top', caption: 'Top askers', rows: ag.customers.filter(c => c.queries > 0), columns: cols, defaultSort: 'queries', defaultDir: 'desc', pageSize: 20, empty: 'No customer asked a query in this view.' };
  }

  function uncategorisedCard(ag) {
    const recs = recordsInScope().filter(r => r.role === 'customer' && r.isQuery && r.category === OTHER);
    const freq = new Map();
    for (const r of recs) {
      const seen = new Set();
      for (const t of r.tokens) {
        if (t.length < 3 || STOPWORDS.has(t) || /^\d+$/.test(t) || seen.has(t)) continue;
        seen.add(t); freq.set(t, (freq.get(t) || 0) + 1);
      }
    }
    const top = [...freq.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 30);
    const catOpts = state.settings.categories.map((c, i) => '<option value="' + i + '">' + esc(c.name) + '</option>').join('');
    let h = '<section class="card result-card" aria-labelledby="h-unc"><div class="card-head"><h3 id="h-unc">Uncategorised queries — ' + fmtN(recs.length) + '</h3></div>'
      + '<p class="muted small">Queries (a "?" or a question word) that matched no category keyword. Add frequent words to a category and the analysis re-runs instantly.</p>';
    if (top.length) {
      h += '<div class="word-add"><label>Add word to<select id="wordTargetCat">' + catOpts + '</select></label></div><ul class="word-cloud">'
        + top.map(([w, n]) => '<li><button class="chip" data-add-word="' + esc(w) + '" title="Add “' + esc(w) + '” to the selected category">' + esc(w) + ' <span class="chip-n">' + n + '</span></button></li>').join('') + '</ul>';
    }
    const cfg = {
      id: 'uncat', caption: 'Uncategorised queries', rows: recs, pageSize: 10, empty: 'No uncategorised queries in this view.',
      columns: [
        { key: 'session', label: 'Session', value: r => r.sessionLabel },
        { key: 'line', label: 'Line', value: r => r.lineStart, html: lineBtn, sortValue: r => r.session.index * 1e7 + r.lineStart },
        { key: 'customer', label: 'Customer', value: r => r.sender },
        { key: 'message', label: 'Message', value: r => r.text, cls: 'msg' },
      ],
    };
    h += '<div id="tbl-uncat">' + tableHtml(cfg) + '</div></section>';
    return h;
  }

  function filteredLogRows() {
    const f = state.view.log;
    const q = f.q.trim().toLowerCase();
    return state.analysis.allRecords.filter(r => {
      if (r.role !== 'customer') return false;
      if (f.session !== 'all' && r.fileId !== f.session) return false;
      if (f.type === 'query' && !r.isQuery) return false;
      if (f.type === 'nonquery' && r.isQuery) return false;
      if (f.category !== 'all' && r.category !== f.category) return false;
      if (f.replied === 'replied' && !(r.isQuery && r.reply)) return false;
      if (f.replied === 'none' && !(r.isQuery && !r.reply)) return false;
      if (f.staff !== 'all' && !(r.reply && r.reply.staffNorm === f.staff)) return false;
      if (q && !(r.text.toLowerCase().includes(q) || r.sender.toLowerCase().includes(q))) return false;
      return true;
    });
  }
  function logCfg() {
    const a = state.analysis;
    const cols = [
      { key: 'session', label: 'Session', value: r => r.sessionLabel, sortValue: r => r.session.index },
      { key: 'line', label: 'Line', value: r => r.lineStart, html: lineBtn, sortValue: r => r.session.index * 1e7 + r.lineStart },
      { key: 'time', label: 'Time', value: r => r.clock, sortValue: r => r.session.index * 1e7 + r.t },
      { key: 'customer', label: 'Customer', value: r => r.sender },
      { key: 'message', label: 'Message', value: r => r.kind === 'reaction' ? '[reaction ' + r.reactionEmoji + ']' : r.text, cls: 'msg' },
      { key: 'category', label: 'Category', value: r => r.category, html: r => r.isQuery ? '<span class="tag">' + esc(r.category) + '</span>' : '<span class="tag tag-muted">' + esc(r.category.replace('Non-query: ', '')) + '</span>' },
      { key: 'kw', label: 'Keyword', value: r => r.matchedKeyword || '' },
    ];
    if (a.mode === 2) {
      cols.push({ key: 'replied', label: 'Reply', value: r => !r.isQuery ? '' : r.reply ? r.reply.staffName : 'No reply found', html: r => !r.isQuery ? '' : r.reply ? '<span class="status status-ok">' + esc(r.reply.staffName) + '</span>' : '<span class="status status-bad">No reply found</span>' });
      cols.push({ key: 'resp', label: 'Response', num: true, value: r => r.reply ? r.reply.sec : '', html: r => r.reply ? fmtDuration(r.reply.sec) : '' });
      cols.push({ key: 'method', label: 'Method', value: r => r.isQuery ? (r.reply ? r.reply.method : 'none') : '' });
    }
    return {
      id: 'log', caption: 'Query log', rows: filteredLogRows(), defaultSort: 'line', defaultDir: 'asc', empty: 'No messages match these filters.',
      csv: () => [queryLogHeader(a.mode)].concat((tableRegistry.log.sortedRows || []).map(r => queryLogRow(r, a.mode))),
      columns: cols,
    };
  }
  function queryLogCard(a) {
    const f = state.view.log;
    const opt = (v, l, cur) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(l) + '</option>';
    let filters = '<div class="filters">'
      + '<label>Session<select data-log="session">' + opt('all', 'All', f.session) + a.sessions.map(s => opt(s.id, s.label, f.session)).join('') + '</select></label>'
      + '<label>Type<select data-log="type">' + opt('all', 'All messages', f.type) + opt('query', 'Queries', f.type) + opt('nonquery', 'Non-queries', f.type) + '</select></label>'
      + '<label>Category<select data-log="category">' + opt('all', 'All', f.category) + a.catNames.map(n => opt(n, n, f.category)).join('') + NQ_ORDER.map(n => opt('Non-query: ' + n, 'Non-query: ' + n, f.category)).join('') + '</select></label>';
    if (a.mode === 2) {
      const staffRows = a.agg.get('all').staffRows;
      filters += '<label>Replied<select data-log="replied">' + opt('all', 'All', f.replied) + opt('replied', 'Replied', f.replied) + opt('none', 'No reply found', f.replied) + '</select></label>'
        + '<label>Staff<select data-log="staff">' + opt('all', 'All', f.staff) + staffRows.map(x => opt(x.norm, x.name, f.staff)).join('') + '</select></label>';
    }
    filters += '<label class="grow">Search<input type="search" data-log="q" value="' + esc(f.q) + '" placeholder="Text or customer name"></label></div>';
    const cfg = logCfg();
    return '<section class="card result-card" aria-labelledby="h-log"><div class="card-head"><h3 id="h-log">Query log</h3><div class="card-tools"><button class="btn btn-small" data-csv="log">CSV (current table)</button></div></div>'
      + '<p class="muted small">Every customer message, with the file line it came from. Select a line number to see the original lines and the matched reply.</p>'
      + filters + '<div id="tbl-log">' + tableHtml(cfg) + '</div></section>';
  }

  function dataQualityCard(a) {
    let h = '<section class="card result-card" aria-labelledby="h-dq"><div class="card-head"><h3 id="h-dq">Data quality</h3><div class="card-tools"><button class="btn btn-small" data-csv-sheet="Data_Quality">CSV</button></div></div><div class="dq-grid">';
    for (const s of a.sessions) {
      const p = s.parsed, rs = p.records, w = p.warnings;
      const inRec = countLinesInRecords(p);
      const ok = p.nonBlankLines === inRec + p.unparsed.length;
      h += '<div class="dq-file"><h4>' + esc(s.label) + ' <span class="muted small">' + esc(s.name) + '</span></h4><dl class="dq-stats">'
        + dqRow('Format', esc(p.formatLabel)) + dqRow('Timestamps', esc(s.timeMode))
        + dqRow('Total lines', fmtN(p.totalLines)) + dqRow('Blank lines', fmtN(p.blankLines))
        + dqRow('Lines inside records', fmtN(inRec)) + dqRow('Unparsed lines', '<span class="' + (p.unparsed.length ? 'text-warn' : '') + '">' + fmtN(p.unparsed.length) + '</span>')
        + dqRow('Line check', ok ? '<span class="status status-ok">' + fmtN(p.nonBlankLines) + ' = ' + fmtN(inRec) + ' + ' + fmtN(p.unparsed.length) + '</span>' : '<span class="status status-bad">mismatch</span>')
        + dqRow('Records', fmtN(rs.length)) + dqRow('Messages', fmtN(rs.filter(r => r.kind === 'message').length))
        + dqRow('"Replying to" threads', fmtN(rs.filter(r => r.kind === 'reply').length)) + dqRow('Reactions', fmtN(rs.filter(r => r.kind === 'reaction').length))
        + dqRow('System / bot records', fmtN(rs.filter(r => r.kind === 'system').length))
        + dqRow('Untabbed continuation lines', fmtN(w.untabbed.length)) + dqRow('Ambiguous headers', fmtN(w.ambiguous.length))
        + dqRow('Unknown recipient phrases', fmtN(w.unknownRecipient.length)) + dqRow('Midnight crossings', fmtN(w.midnight.length))
        + (p.replacementChars ? dqRow('Undecodable characters', '<span class="text-warn">' + fmtN(p.replacementChars) + '</span>') : '')
        + '</dl>';
      if (p.unparsed.length) {
        h += '<details><summary>Unparsed lines (' + p.unparsed.length + ')</summary><ul class="unparsed">' + p.unparsed.slice(0, 500).map(u => '<li><span class="mono">L' + u.line + '</span> <span class="muted small">' + esc(u.reason) + '</span><br><code>' + esc(u.text.slice(0, 300)) + '</code></li>').join('') + '</ul>'
          + (p.unparsed.length > 500 ? '<p class="small muted">Showing the first 500. All of them are in the Data_Quality sheet.</p>' : '') + '</details>';
      }
      const warnLines = w.untabbed.map(n => 'L' + n + ' continuation without tab').concat(w.ambiguous.map(x => 'L' + x.line + ' ambiguous header: ' + x.note), w.unknownRecipient.map(n => 'L' + n + ' unknown recipient'), w.midnight.map(n => 'L' + n + ' crossed midnight'), w.backwards.map(n => 'L' + n + ' time went backwards'));
      if (warnLines.length) h += '<details><summary>Warnings (' + warnLines.length + ')</summary><ul class="small">' + warnLines.slice(0, 300).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></details>';
      h += '</div>';
    }
    h += '</div>';
    if (a.staff.variants.length) h += '<details class="small"><summary>' + a.staff.variants.length + ' display names merged because they differ only in case, spacing or emoji</summary><ul>' + a.staff.variants.slice(0, 300).map(v => '<li>' + v.names.map(esc).join(' · ') + '</li>').join('') + '</ul></details>';
    if (a.ambiguousExplicit.length) h += '<p class="small text-warn">' + a.ambiguousExplicit.length + ' "Replying to" quotes matched messages from several customers and were not counted.</p>';
    h += '</section>';
    return h;
  }
  function dqRow(k, v) { return '<div><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>'; }

  function exportsCard(a) {
    const names = sheetNames(a);
    return '<section class="card result-card" aria-labelledby="h-exp"><div class="card-head"><h3 id="h-exp">Exports</h3></div>'
      + '<p class="muted small">The Excel file holds every sheet below in one workbook. The .zip holds the same sheets as CSV files (UTF-8 with BOM, so Excel shows emoji and Indic script correctly). File names start with <code>' + esc(exportBaseName(a)) + '</code>.</p>'
      + '<div class="sheet-list">' + names.map(n => '<button class="btn btn-small" data-csv-sheet="' + n + '">' + esc(n) + '.csv</button>').join('') + '</div></section>';
  }
  function rulesCard(a) {
    return '<details class="card rules"><summary><h3>Rules this analysis used</h3></summary><ul class="small">'
      + '<li><strong>Customer</strong> = any sender who is not staff and not a bot. Staff = names in your list' + (a.mode === 1 ? ' (none entered)' : '') + ' plus ticked detected senders.</li>'
      + '<li><strong>Non-query</strong> types are checked first: reactions; messages with no letters or digits; messages made only of greeting / thanks / acknowledgement words; appreciation with no "?", question word or request word.</li>'
      + '<li><strong>Query</strong> = matches a category keyword, contains "?", or starts with a question word. Highest-priority category wins; other matches go to secondary categories.</li>'
      + '<li>Keywords are matched on normalised text (lowercase, punctuation removed). Keywords of 4 letters or fewer, or written in "quotes", match whole words only; longer ones match from the start of a word (so "record" matches "recording").</li>'
      + '<li><strong>Engagement reply</strong> = the same short text (5 words or fewer, no "?") sent by ' + BURST_MIN_CUSTOMERS + '+ different customers within ±' + (BURST_WINDOW_SEC / 60) + ' minutes (for example everyone typing "YES"), or words like "me", "1", "a".</li>'
      + '<li><strong>Repeats</strong>: ' + (a.settings.collapseRepeats ? 'the same customer sending the same query text again within ' + a.settings.repeatWindowMin + ' minutes of the counted copy is shown as "Repeat (collapsed)", not as a new query.' : 'off — every copy counts.') + '</li>'
      + (a.mode === 2 ? '<li><strong>Replies</strong> (in order): explicit "Replying to" quote (prefix match, any time later in the session); a direct message to the customer within ' + a.settings.replyWindowMin + ' min; a message to Everyone naming the customer (full name, or a first name that is unique in the session) within ' + a.settings.replyWindowMin + ' min. A direct or mention reply closes all of that customer\'s open queries since the last reply to them. Each query is credited once, to the first staff member.</li>' : '')
      + '<li>A session that crosses midnight (time jumps back more than 6 hours) moves to the next date.</li></ul></details>';
  }
  function sheetNames(a) {
    return a.mode === 2
      ? ['Summary', 'Category_Breakdown', 'Query_Log', 'Staff_Performance', 'Unanswered_Queries', 'Top_Customers', 'Queries_Over_Time', 'Data_Quality']
      : ['Summary', 'Category_Breakdown', 'Query_Log', 'Top_Customers', 'Queries_Over_Time', 'Data_Quality'];
  }

  /* ---------- detail dialog ---------- */
  function findRecord(key) {
    const [fid, idx] = key.split(':');
    const s = state.analysis.sessions.find(x => x.id === fid);
    return s ? s.records[+idx] : null;
  }
  function sourceLinesHtml(r) {
    const lines = r.session.parsed.lines;
    let h = '<pre class="source">';
    for (let n = r.lineStart; n <= r.lineEnd; n++) h += '<span class="ln">' + n + '</span>' + esc(lines[n - 1].replace(/\t/g, '→   ')) + '\n';
    return h + '</pre>';
  }
  function openDetail(key) {
    const r = findRecord(key);
    if (!r) return;
    const dlg = $('#detailDialog');
    $('#detailTitle').textContent = r.sessionLabel + ' · ' + r.sourceFile + ' · line ' + r.lineStart + (r.lineEnd > r.lineStart ? '–' + r.lineEnd : '');
    let h = '<h4>Original lines</h4>' + sourceLinesHtml(r);
    h += '<dl class="detail-grid">'
      + dqRow('Customer', esc(r.sender)) + dqRow('Recipient', esc(r.recipientRaw || '—')) + dqRow('Time', esc(r.clock + (r.timestamp ? ' (' + r.timestamp + ')' : '')))
      + dqRow('Classified as', r.isQuery ? '<span class="tag">Query · ' + esc(r.category) + '</span>' : '<span class="tag tag-muted">' + esc(r.category) + '</span>')
      + (r.matchedKeyword ? dqRow('Matched keyword', '<code>' + esc(r.matchedKeyword) + '</code>') : '')
      + (r.secondary && r.secondary.length ? dqRow('Secondary categories', esc(r.secondary.join(', '))) : '')
      + (r.burst ? dqRow('Note', 'Part of a burst of identical short messages (engagement)') : '')
      + '</dl>';
    if (r.repeatOf) h += '<h4>Repeat of line ' + r.repeatOf.lineStart + ' (counted copy)</h4>' + sourceLinesHtml(r.repeatOf);
    if (state.analysis.mode === 2 && r.isQuery) {
      if (r.reply) {
        const m = { explicit: 'explicit — the staff message quotes this query ("Replying to")', direct: 'direct — staff messaged this customer directly within the reply window', mention: 'mention — a message to Everyone named this customer within the reply window' }[r.reply.method];
        h += '<h4>Matched reply — ' + esc(r.reply.staffName) + ', after ' + esc(fmtDuration(r.reply.sec)) + '</h4><p class="small">Method: ' + esc(m) + '</p>' + sourceLinesHtml(r.reply.record);
      } else h += '<h4>No reply found</h4><p class="small muted">No staff message matched this query under the reply rules (window ' + state.analysis.settings.replyWindowMin + ' min).</p>';
    }
    $('#detailBody').innerHTML = h;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  /* ---------- exports ---------- */
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function csvBlob(aoa) { return new Blob([toCSV(aoa)], { type: 'text/csv;charset=utf-8' }); }
  function downloadSheetCsv(name) {
    const a = state.analysis; if (!a) return;
    const T = buildTables(a);
    if (T[name]) download(exportBaseName(a) + '_' + name + '.csv', csvBlob(T[name]));
  }
  function downloadTableCsv(id) {
    const cfg = tableRegistry[id]; if (!cfg) return;
    download(exportBaseName(state.analysis) + '_' + id + '.csv', csvBlob(tableToAoa(cfg)));
  }
  async function downloadZip() {
    const a = state.analysis; if (!a || !state.libs.zip) return;
    const zip = new root.JSZip();
    const T = buildTables(a);
    for (const [name, aoa] of Object.entries(T)) zip.file(name + '.csv', toCSV(aoa));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    download(exportBaseName(a) + '.zip', blob);
  }
  function downloadXlsx() {
    const a = state.analysis; if (!a || !state.libs.xlsx) return;
    const X = root.XLSX;
    const T = buildTables(a);
    const wb = X.utils.book_new();
    for (const [name, aoa0] of Object.entries(T)) {
      const aoa = aoa0.map(row => (row || []).map(v => (typeof v === 'string' && v.length > 32000 ? v.slice(0, 32000) + '… [truncated]' : v)));
      const ws = X.utils.aoa_to_sheet(aoa);
      const widths = [];
      for (const row of aoa.slice(0, 400)) (row || []).forEach((v, i) => { const l = Math.min(60, String(v == null ? '' : v).length + 2); widths[i] = Math.max(widths[i] || 8, l); });
      ws['!cols'] = widths.map(w => ({ wch: w }));
      if (['Query_Log', 'Unanswered_Queries', 'Top_Customers', 'Staff_Performance', 'Queries_Over_Time'].includes(name) && aoa.length > 1) {
        ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
      }
      X.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    }
    const out = X.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
    download(exportBaseName(a) + '.xlsx', new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  /* ---------- stepper ---------- */
  function updateStepper() {
    const has = state.files.length > 0;
    $$('.stepper a').forEach(a => {
      const n = +a.dataset.step;
      a.classList.toggle('done', has && n === 1);
      a.classList.toggle('ready', has && n > 1);
    });
  }

  /* ---------- wiring ---------- */
  function initUI() {
    state.settings = loadSettings();
    applyTheme();
    checkLibs();
    if (root.matchMedia) {
      const mq = root.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', () => { if (!state.settings.theme) applyTheme(); });
    }
    $('#themeToggle').addEventListener('click', () => {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      state.settings.theme = dark ? 'light' : 'dark';
      saveSettings(); applyTheme();
    });

    // upload
    const dz = $('#dropZone'), fi = $('#fileInput');
    fi.addEventListener('change', () => { handleFiles(fi.files); fi.value = ''; });
    dz.addEventListener('click', e => { if (e.target === fi || e.target.closest('label')) return; if (e.target === dz || e.target.closest('.drop-inner') && !e.target.closest('label')) fi.click(); });
    dz.addEventListener('keydown', e => { if (e.target === dz && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fi.click(); } });
    ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave', 'dragend'].forEach(t => dz.addEventListener(t, e => { if (!dz.contains(e.relatedTarget)) dz.classList.remove('drag'); }));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drag'); if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files); });
    document.addEventListener('dragover', e => e.preventDefault());
    document.addEventListener('drop', e => { if (!dz.contains(e.target)) e.preventDefault(); });
    const fl = $('#fileList');
    fl.addEventListener('click', onFileListEvent);
    fl.addEventListener('input', onFileListEvent);
    fl.addEventListener('change', onFileListEvent);

    // staff
    const ta = $('#staffNames');
    ta.value = state.settings.staffText;
    ta.addEventListener('input', () => { state.settings.staffText = ta.value; saveSettings(); renderStaffPanels(); scheduleAnalysis(350); });
    $('#step-staff').addEventListener('change', e => {
      const d = e.target.dataset && e.target.dataset.detected;
      if (d != null) { if (e.target.checked) state.uncheckedDetected.delete(d); else state.uncheckedDetected.add(d); scheduleAnalysis(0); }
    });
    $('#step-staff').addEventListener('click', e => {
      const add = e.target.closest('[data-add-staff]');
      const use = e.target.closest('[data-use-name]');
      if (add) {
        const lines = ta.value.split(/\r?\n/).filter(l => l.trim());
        lines.push(add.dataset.addStaff);
        ta.value = lines.join('\n'); state.settings.staffText = ta.value; saveSettings(); scheduleAnalysis(0);
      }
      if (use) {
        ta.value = ta.value.split(/\r?\n/).map(l => (l.trim() === use.dataset.replace ? use.dataset.useName : l)).join('\n');
        state.settings.staffText = ta.value; saveSettings(); scheduleAnalysis(0);
      }
    });
    const rw = $('#replyWindow'), cr = $('#collapseRepeats'), rpw = $('#repeatWindow');
    rw.value = state.settings.replyWindowMin; cr.checked = state.settings.collapseRepeats; rpw.value = state.settings.repeatWindowMin;
    rw.addEventListener('input', () => { const v = parseFloat(rw.value); if (v > 0) { state.settings.replyWindowMin = v; saveSettings(); scheduleAnalysis(300); } });
    cr.addEventListener('change', () => { state.settings.collapseRepeats = cr.checked; rpw.disabled = !cr.checked; saveSettings(); scheduleAnalysis(0); });
    rpw.disabled = !cr.checked;
    rpw.addEventListener('input', () => { const v = parseFloat(rpw.value); if (v > 0) { state.settings.repeatWindowMin = v; saveSettings(); scheduleAnalysis(300); } });

    // categories
    renderCategoryEditor();
    const ce = $('#categoryEditor');
    ce.addEventListener('click', onCategoryEvent);
    ce.addEventListener('input', onCategoryEvent);
    $('#btnAddCat').addEventListener('click', addCategory);
    $('#btnExportCats').addEventListener('click', exportCategories);
    $('#btnImportCats').addEventListener('click', () => $('#importCatsInput').click());
    $('#importCatsInput').addEventListener('change', e => { if (e.target.files[0]) importCategories(e.target.files[0]); e.target.value = ''; });
    $('#btnResetCats').addEventListener('click', () => {
      if (!confirm('Replace all categories and question words with the defaults? Your edits will be lost (export them first if you want to keep them).')) return;
      const d = defaultSettings();
      state.settings.categories = d.categories; state.settings.questionWords = d.questionWords;
      saveSettings(); renderCategoryEditor(); scheduleAnalysis(0);
    });
    $('#questionWords').addEventListener('input', e => { state.settings.questionWords = parseKeywordList(e.target.value); saveSettings(); scheduleAnalysis(350); });

    // results (delegated)
    const res = $('#results');
    let searchTimer = 0;
    res.addEventListener('click', e => {
      const t = e.target;
      const sortB = t.closest('.th-sort');
      if (sortB) { const ts = tableState(sortB.dataset.table); const k = sortB.dataset.sort; if (ts.sort === k) ts.dir = ts.dir === 'asc' ? 'desc' : 'asc'; else { ts.sort = k; ts.dir = 'asc'; } ts.page = 1; rerenderTable(sortB.dataset.table); return; }
      const pg = t.closest('[data-page]');
      if (pg) { tableState(pg.dataset.table).page = +pg.dataset.page; rerenderTable(pg.dataset.table); const box = document.getElementById('tbl-' + pg.dataset.table); if (box) box.scrollIntoView({ block: 'nearest' }); return; }
      const det = t.closest('[data-detail]');
      if (det) { openDetail(det.dataset.detail); return; }
      const csv = t.closest('[data-csv]');
      if (csv) { downloadTableCsv(csv.dataset.csv); return; }
      const sh = t.closest('[data-csv-sheet]');
      if (sh) { downloadSheetCsv(sh.dataset.csvSheet); return; }
      if (t.closest('#btnXlsx')) { try { downloadXlsx(); } catch (err) { alert('Excel export failed: ' + err.message); } return; }
      if (t.closest('#btnZip')) { downloadZip().catch(err => alert('Zip export failed: ' + err.message)); return; }
      const w = t.closest('[data-add-word]');
      if (w) {
        const sel = $('#wordTargetCat');
        const c = state.settings.categories[+sel.value];
        if (c && !c.keywords.includes(w.dataset.addWord)) { c.keywords.push(w.dataset.addWord); saveSettings(); renderCategoryEditor(); scheduleAnalysis(0); }
      }
    });
    res.addEventListener('change', e => {
      if (e.target.id === 'scopeSelect') { state.view.scope = e.target.value; ['staff', 'unanswered', 'top', 'uncat'].forEach(id => { if (state.view.tables[id]) state.view.tables[id].page = 1; }); renderResults(); return; }
      const k = e.target.dataset && e.target.dataset.log;
      if (k && k !== 'q') { state.view.log[k] = e.target.value; tableState('log').page = 1; rerenderTable('log'); }
    });
    res.addEventListener('input', e => {
      if (e.target.dataset && e.target.dataset.log === 'q') {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { state.view.log.q = e.target.value; tableState('log').page = 1; rerenderTable('log'); }, 200);
      }
    });

    // dialog
    const dlg = $('#detailDialog');
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });

    renderFileList();
    renderStaffPanels();
    renderResults();
    // Libraries are loaded with `defer` before this script, but re-check once everything has loaded
    root.addEventListener('load', () => { checkLibs(); if (state.analysis) renderResults(); });
    root.ZCA.ui = { handleFiles, state, runAnalysis };
  }

  document.addEventListener('DOMContentLoaded', () => { if (document.getElementById('app')) initUI(); });
})(typeof window !== 'undefined' ? window : globalThis);
