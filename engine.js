/* BriefReady engine — rule-based, runs fully in the browser. No AI, no network. */
(function (root) {
  'use strict';

  const SLOTS = [
    { id: 'deliverable', name: 'Deliverable' },
    { id: 'scope', name: 'Scope' },
    { id: 'features', name: 'Features' },
    { id: 'content', name: 'Content' },
    { id: 'design', name: 'Design direction' },
    { id: 'responsibilities', name: 'Approval / responsibilities' },
    { id: 'deadline', name: 'Deadline' },
    { id: 'budget', name: 'Budget & payment' },
    { id: 'revisions', name: 'Revisions' },
    { id: 'done', name: 'Definition of done' },
    { id: 'platform', name: 'Platform / hosting' },
    { id: 'ownership', name: 'Ownership' },
  ];
  const SLOT_NAME = Object.fromEntries(SLOTS.map(s => [s.id, s.name]));
  // Slots that don't apply to a given kind of deliverable
  const SKIP = { design: ['features', 'platform'], content: ['features'], video: ['features'], service: ['features', 'ownership'] };

  // Devanagari-safe boundaries: \b does not work for Hindi script, so use Unicode lookarounds.
  const hw = (alt, flags = 'gu') => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alt})(?![\\p{L}\\p{M}\\p{N}])`, flags);
  const HI_MONTH = 'जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर';
  const DELIVERABLES = [
    [/\b(seo audit|social media management|google ads|meta ads|facebook ads|instagram ads|ad campaigns?|digital marketing|marketing campaign|lead generation|seo services?)\b/i, 'service'],
    [/\b(e-?commerce (?:website|site|store)|shopify store|online store|booking system|web portal|marketplace|online platform|web platform|crm|erp|saas (?:platform|product|app)|chatbot|news portal|blog website|landing page|web ?app(?:lication)?|website|web ?site|portfolio site|dashboard)\b/i, 'web'],
    [/\b(android app|ios app|iphone app|mobile apps?|flutter app|mobile game|game|apps?)\b/i, 'app'],
    [/\b(logo|brand(?:ing)? kit|branding|poster|flyer|banner|business cards?|brochure|menu card|visiting cards?|ui design|ux design|mockups?|wireframes?|thumbnails?|packaging design|illustrations?|social media (?:posts?|creatives?)|instagram posts?|pitch deck|presentation|ppt|infographics?|t-?shirt designs?|label design|merch(?:andise)? design|stickers?)\b/i, 'design'],
    [/\b(blog posts?|blogs?|articles?|website copy|copywriting|newsletters?|scripts?|captions?|e-?book|content writing|product descriptions?|resume|cv|linkedin profile|press release|translation|ad copy|email campaign|product listings?)\b/i, 'content'],
    [hw('वेबसाइट|साइट|वेब ?ऐप', 'iu'), 'web'],
    [hw('मोबाइल ऐप|ऐप|एप|एप्लीकेशन|एप्लिकेशन', 'iu'), 'app'],
    [hw('लोगो|पोस्टर|बैनर|विज़िटिंग कार्ड|बिज़नेस कार्ड|फ़्लायर', 'iu'), 'design'],
    [hw('ब्लॉग|लेख|कंटेंट|आर्टिकल', 'iu'), 'content'],
    [hw('वीडियो|रील', 'iu'), 'video'],
    [/\b(promo video|voice ?over|podcast editing|motion graphics|intro video|youtube shorts|shorts|youtube videos?|videos?|reels?|video editing|animation)\b/i, 'video'],
  ];

  const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|a couple of)';
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const ABS_DATE = new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4})\\b`, 'gi');
  const DEADLINE_CUE = /\b(by|before|deadline|due|till|until|deliver|ready|launch|live|need(?:ed)? (?:it|this)?|submit|complete|finish|tak|chahiye|timeline)\b|तक|चाहिए|डेडलाइन|पहले/i;
  // A date in these sentences is about something else (feedback, a call, the event itself), not the deadline.
  const NOT_DEADLINE = /\b(?:i|we)\s+(?:can|will|'ll|shall|would)\s+(?:share|send|provide|give|upload|email)\b|\b(feedback|reply|respond|response|call|meeting|discuss|talk|fest|festival|event|wedding|party|ceremony|function|exhibition|conference|birthday)\b/i;
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const REL_DATE = /\b(?:(?:by|on|before|till|until)\s+)?(?:(next|this|coming)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b|\b(tomorrow|day after tomorrow|tonight|today|end of (?:the |this |next )?(?:week|month)|next week|next month|this week(?:end)?|in\s+\d+\s+(?:days?|weeks?|months?)|within\s+(?:\d+|a|one|two|three)\s+(?:days?|weeks?|months?)|kal tak|parso tak|parson tak|agle hafte(?: tak)?|is hafte(?: tak)?|agle mahine(?: tak)?|mahine ke end tak|\d+\s+din(?: mein| me| tak)?)\b/gi;
  const AMOUNT = /(?:₹|rs\.?|inr|\$|usd|€|£)\s?\d[\d,]*(?:\.\d+)?\s*(?:k|lakhs?|lacs?|l|thousand)?(?:\s*-\s*\d[\d,]*\s*(?:k|lakhs?)?)?\b|\b\d[\d,]*\s*(?:hazaar|hazar|hajar|hazār)\b|\b\d[\d,]*(?:\.\d+)?\s*(?:k|lakhs?|lacs?|thousand)?\s*(?:rs\b|rupees|inr|usd|dollars|\/-)/gi;
  const BUDGET_NUM = /\b(?:budget|pay(?:ing)?|price|cost|charge|quote|fees?|rate)\b[^.!?\n]{0,25}?\b(\d[\d,]*\s*(?:k|lakhs?|lacs?|thousand)?(?:\s*-\s*\d[\d,]*\s*(?:k|lakhs?)?)?)(?![\d\/])\b/gi;

  // Vague-term dictionary: [regex, category, slot]
  const VAGUE = [
    [/\b(a\.?s\.?a\.?p|quickly|quick|urgent(?:ly)?|soon|at the earliest|immediately|right away|jaldi(?: se)?|jald|turant|abhi chahiye)\b/gi, 'urgency', 'deadline'],
    [/\b(whenever|no rush|take your time|flexible timeline)\b/gi, 'flexible', 'deadline'],
    [/\b(acc?h+a sa|acha sa|achha sa|sundar|badhiya|mast|zabardast|dhansu|modern type|modern sa|modern|clean|calm|festive|outdated|stand out|warm|royal|cute|minimal(?:istic)?|sleek|elegant|stylish|trendy|premium|classy|attractive|beautiful|nice|cool|catchy|eye-catching|unique|creative|fresh|vibrant|fancy|aesthetic|luxurious|bold|fun|playful|good[- ]looking)\b/gi, 'style', 'design'],
    [/\b(professional|high[- ]quality|better|faster|top[- ]notch|good|great|best|amazing|awesome|perfect|impactful|engaging)\b/gi, 'quality', 'design'],
    [/\b(user[- ]friendly|intuitive|easy to use|seo[- ]friendly|scalable|robust|secure|smooth)\b/gi, 'quality', 'features'],
    [/\b(?:around|about|approx\.?|roughly)\s+\d+\s+(?:posts|pages|screens|products|videos|articles|reels|items)\b|\b\d+\s*-\s*\d+\s+(?:pages|screens)\b/gi, 'quantity', 'scope'],
    [/\b(simple sa|basic sa|normal sa|chhota sa|chota sa|simple|basic|standard|normal)\b/gi, 'simple', 'scope'],
    [/\b(kuch|thode|bahut saare|bohot saare|some|a few|few|several|many|lots of|a lot of|multiple|etc\.?|and so on|and more|everything|all (?:the )?features)\b/gi, 'quantity', 'scope'],
    [/\b(budget is flexible|flexible budget|open budget|budget (?:is )?no issue|kam budget|budget kam|sasta|sasti|kam paise|cheap|affordable|low budget|reasonable|budget[- ]friendly|not too expensive|nominal|minimal cost|best price)\b/gi, 'budget', 'budget'],
    [/\b(jitne (?:bhi )?changes|unlimited (?:revisions|changes)|as many (?:changes|revisions)(?: as needed)?|until (?:i'?m|we'?re|i am|we are) (?:happy|satisfied))\b/gi, 'revisions', 'revisions'],
  ];
  VAGUE.push(
    [hw('अच्छा|अच्छी|अच्छे|सुंदर|आधुनिक|बढ़िया|मॉडर्न|आकर्षक|शानदार|स्टाइलिश|प्रीमियम|क्लासी'), 'style', 'design'],
    [hw('प्रोफेशनल|बेहतरीन|बेस्ट|यूज़र फ्रेंडली'), 'quality', 'design'],
    [hw('सिंपल|साधारण|सादा|बेसिक|छोटा सा|छोटी सी'), 'simple', 'scope'],
    [hw('जल्दी|जल्द|तुरंत|अर्जेंट|फौरन|जल्द से जल्द'), 'urgency', 'deadline'],
    [hw('सस्ता|सस्ती|कम बजट|कम पैसे|बजट कम'), 'budget', 'budget'],
    [hw('कुछ|थोड़े|थोड़ा|बहुत सारे'), 'quantity', 'scope'],
    [/\b(up ?to you|your choice|your call|you decide|you can decide|whatever you (?:think|feel|like|suggest|prefer)|as you (?:wish|like|think)|i leave it to you|leave it to you|aap dekh lo|aap decide karo|aap decide kar lo|jo aapko (?:theek|thik|sahi) lage|kuch bhi chalega|anything works)\b/gi, 'delegated', 'design'],
    [hw('आप देख लो|आप देख लीजिए|जो आपको ठीक लगे|कुछ भी चलेगा'), 'delegated', 'design'],
    [/\b(not sure|i'?m not sure|no idea|don'?t know yet|pata nahi|pakka nahi|maybe|might|possibly|probably|shayad)\b/gi, 'uncertain', 'scope'],
    [hw('पता नहीं|शायद|पक्का नहीं'), 'uncertain', 'scope'],
  );
  // Small local "NLP" layer: catch misspelled vague words (Damerau–Levenshtein ≤ 1, or ≤ 2 for long words).
  const FUZZY = { modern: 'style', attractive: 'style', beautiful: 'style', elegant: 'style', stylish: 'style', premium: 'style', creative: 'style', minimal: 'style', professional: 'quality', urgent: 'urgency', urgently: 'urgency', quickly: 'urgency', immediately: 'urgency', affordable: 'budget', reasonable: 'budget' };
  const FUZZY_OK = new Set(['create', 'creates', 'creating', 'creation', 'creations', 'crate', 'crates', 'simply', 'sample', 'single', 'models', 'modest', 'modem', 'modems', 'modern', 'urgency', 'attraction', 'attractions', 'attracted', 'attracts', 'elements', 'element', 'premise', 'premises', 'premiere', 'premier', 'creature', 'creatures', 'creation', 'creating', 'created', 'creator', 'creators', 'quietly', 'quickly', 'immediate', 'beautify', 'minimum', 'minimal', 'eligant', 'reasons', 'seasonable', 'treasonable', 'urge', 'argent', 'regent', 'stylist', 'stylists', 'premiums', 'professionals', 'modernize', 'modernise']);
  function osa(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // Phrases where a vague word is just politeness, not a requirement
  const EXCLUDE = /\b(everything (?:else )?is (?:fine|ok|okay|good|perfect)|best regards|all the best|good (?:morning|evening|afternoon|day|night)|hope (?:you(?:'re| are)|u r) (?:good|well|doing good)|great day|quick question|nice to (?:meet|e?-?meet|connect)|sounds good|looks good|thank you so much|some time\b(?= to)|good work|great work|warm regards|kind regards|warm wishes|best wishes|good to go|have a nice day|have a great day|nice day|talk soon|reply soon|hear from you soon|see you soon|quick call|quick chat|best(?=,?\s*\n)|best(?=,?\s*$))\b/gi;
  const LIKE_REF = /\b(?:like|similar to|same as|inspired by|copy of|clone of|jaisa|jaisi|jaise)\s+(?:the\s+)?((?:[A-Z][\w&'.-]*)(?:\s+[A-Z][\w&'.-]*)?|[a-z0-9-]+\.(?:com|in|io|co|app))/g;
  const LIKE_BRAND = /\b(?:like|similar to|same as|inspired by|copy of|clone of)\s+(?:the\s+)?(zomato|swiggy|uber|ola|rapido|airbnb|oyo|amazon|flipkart|myntra|meesho|netflix|hotstar|instagram|whatsapp|facebook|youtube|spotify|zepto|blinkit|bigbasket|paytm|phonepe|gpay|apple|nike|canva|notion|linkedin|twitter|tiktok|makemytrip|byjus|unacademy|duolingo|tinder|shopify|stripe|udemy|coursera|practo|urban company|nykaa|lenskart|cred|groww|zerodha)\b/gi;
  const BRAND_HI = hw('(?:ज़ोमैटो|जोमैटो|स्विगी|उबर|अमेज़न|फ्लिपकार्ट|ओला)\\s*(?:जैसा|जैसी|जैसे)');

  const FEATURES = /\b(login|log-?in|sign ?up|signup|registration|payment gateway|online payments?|payments?|cart|checkout|search|filters?|contact form|enquiry form|booking|appointments?|live chat|chat|notifications?|admin panel|cms|blog section|gallery|google maps?|maps?|reviews?|ratings?|order tracking|delivery tracking|tracking|multi-?language|whatsapp (?:button|integration)|newsletter signup|analytics|seo|dark mode|wishlist|coupons?|invoices?|online ordering|wallet|referrals?|loyalty points|rewards|subscriptions?|otp(?: login)?|google login|social login|multi-?vendor|inventory|stock management|live tracking|pay online|online pay\w*|cash on delivery|cod|class schedule|push notifications|subtitles|class booking|membership)\b/gi;
  const SCOPE_COUNT = new RegExp(`\\b${NUM}\\s+(?:[a-z-]+\\s+)?(?:pages?|screens?|sections?|posts?|articles?|blogs?|concepts?|options?|designs?|variations?|videos?|reels?|products?|logos?|banners?|slides?|words?|minutes?|mins?|seconds?|secs?)\\b`, 'gi');
  const PAGE_NAMES = /\b(home|about(?: us)?|contact(?: us)?|services|pricing|gallery|faq|portfolio|team|testimonials|menu|shop|careers|classes|schedule|courses|events|products|blog|booking|order|reviews|locations?)\b/gi;
  const CONTENT_CLIENT = /\b(?:i'?ll|i will|we'?ll|we will|i can|we can|i'?m going to|i shall)\s+(?:send|provide|share|give|supply|upload|email|mail)\b[^.!?\n,;]*?\b(?:content|text|copy|images?|photos?|pictures?|pics|logos?|name|details|assets|files?|videos?|footage|script|resume|cv|data|products?|prices?|menu|info(?:rmation)?|brand|guidelines|access|credentials|domain|hosting|banners?|catalog(?:ue)?|documents?|docs?|samples?|references?|audio|music)\b[^.!?\n,;]*/gi;
  const CONTENT_YOU = /\b(?:you|u)\s+(?:will\s+|need to\s+|should\s+|have to\s+|can\s+|please\s+)?(?:write|provide|source|create|arrange|handle)\s+(?:the\s+|all\s+)?(?:content|text|copy|images|photos|pictures)\b/gi;
  const CONTENT_HI = /[^.!?\n,;]{0,30}\b(?:bhej|de|send kar|provide kar|share kar)\s?(?:dunga|dungi|denge|doonga|doongi|dena)\b/gi;
  const CONTENT_DEV = /[^।.!?\n,;]{0,25}(?:भेज|दे)\s?(?:दूंगा|दूँगा|दूंगी|दूँगी|देंगे|दूगा)/gu;
  const CONTENT_PASSIVE = /\b(?:raw footage|footage|content|images|photos|files|text|assets|copy)\s+(?:will be|would be|is being)\s+(?:shared|provided|sent|given|uploaded)\b[^.!?\n,;]*/gi;
  const CONTENT_READY = /\b(?:content|text|copy|images|photos|logo|pictures|script|brief|files?)\s+(?:is\s+|are\s+)?(?:ready|available|attached|done)\b/gi;
  const DESIGN_CONF = /\bcolou?rs?\b[^.!?\n]{0,25}?\b(?:should|must|will|have to|need to)\s+be\s+(?:in\s+)?(?:red|blue|green|black|white|gold(?:en)?|yellow|orange|pink|purple|brown|gr[ae]y|navy|maroon|beige|teal|pastel|cream|ivory|silver|peach|mint|lavender|olive|coral|magenta|cyan|turquoise|saffron)(?:\s*(?:and|&|,)\s*(?:red|blue|green|black|white|gold(?:en)?|yellow|orange|pink|purple|brown|gr[ae]y|navy|maroon|beige|teal|pastel|cream|ivory|silver|peach|mint|lavender|olive|coral|magenta|cyan|turquoise|saffron))*\b|https?:\/\/[^\s)]+|#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|\b(?:brand guidelines|style guide|brand colou?rs?)\b|\b(?:dark|light) (?:mode|theme)\b|\b(?:red|blue|green|black|white|gold(?:en)?|yellow|orange|pink|purple|brown|gr[ae]y|navy|maroon|beige|teal|pastel|cream|ivory|silver|peach|mint|lavender|olive|coral|magenta|cyan|turquoise|saffron)(?:\s*(?:and|&|,)\s*(?:red|blue|green|black|white|gold(?:en)?|yellow|orange|pink|purple|brown|gr[ae]y|navy|maroon|beige|teal|pastel|cream|ivory|silver|peach|mint|lavender|olive|coral|magenta|cyan|turquoise|saffron))*\s+(?:colou?rs?|theme|palette|tones?)\b|\b(?:colou?rs?|theme|palette)\s*(?:should be|:|-|=|are|is)\s*[a-z#0-9 ,&]+/gi;
  const REVISIONS = new RegExp(`\\b${NUM}\\s+(?:baar\\s+|rounds?\\s+of\\s+)?(?:revisions?|changes|iterations|corrections)\\b|\\b(?:revisions?|changes)\\s*[:=-]\\s*${NUM}\\b`, 'gi');
  const DONE = /\b(?:done when|finished when|complete when|considered (?:done|complete)|final files?(?: in| as)?|deliver(?:ed)? (?:it )?(?:as|in)|go(?:es)? live|live on (?:my|our|the) (?:domain|site)|(?:png|jpe?g|svg|pdf|eps|psd|figma|mp4|mov|docx?|google docs?|source files?|ai files?)(?:\s*(?:,|and|&|\+|\/)\s*(?:png|jpe?g|svg|pdf|eps|psd|figma|mp4|mov|docx?|source files?|ai files?))*\b)/gi;
  const PLATFORM = /\b(android|ios|iphone|both platforms|wordpress|shopify|wix|webflow|squarespace|instagram|youtube|linkedin|facebook|play ?store|app ?store|hosting|my domain|our domain|domain name|aws|vercel|netlify|godaddy|hostinger|react|django|flutter)\b/gi;
  const RESP = /\b(?:(?:i|we|my (?:partner|boss|manager|team|co-?founder)|our (?:team|manager))\s+(?:will\s+|would\s+)?(?:approve|review|sign off|decide|give (?:final )?approval)|approved by [\w ]{2,25}|final approval (?:by|from|with) [\w ]{2,25}|final (?:say|approval|decision) (?:is|will be) (?:with|by) [\w ]{2,25}|point of contact (?:is|will be) [\w ]{2,25})\b/gi;
  // Work the client hands to the freelancer: "You will handle the hosting", "Aap Play Store pe upload kar dena"
  const PROVIDER_TASK = /\b(?:you|u)\s+(?:will\s+|would\s+|need to\s+|have to\s+|should\s+|must\s+|can\s+|please\s+)(?:also\s+)?(?:handle|manage|take care of|set ?up|arrange|upload|publish|deploy|register|buy|purchase|configure|install|maintain|submit|integrate|connect|migrate|launch)\b[^.!?\n,;]*/gi;
  const PROVIDER_TASK_HI = /\b(?:aap|ap|tum|aapko|apko|tumhe)\b[^.!?\n,;]{2,40}?\b(?:kar dena|kar dijiye|kar dijiyega|kar do|karna hoga|karna hai|kar lena|sambhal lena|handle kar lena)\b/gi;
  // How the client will pay (not a payment feature of the product)
  const PAY_METHOD = /\b(?:upi|gpay|google pay|phone ?pe|paytm|bank transfer|neft|imps|rtgs|cheque|paypal|wise|bank account)\b/gi;
  const OWNERSHIP = /\b(?:full (?:rights|ownership)|ownership|copyright|ip rights|exclusive rights|(?:i|we) (?:will )?own (?:the|all)[\w ]{0,20}|hand over (?:the )?source (?:code|files))\b/gi;

  // ---------- helpers ----------
  function sentences(text) {
    const out = []; const re = /[^.!?\n।]+[.!?।]*/g; let m;
    while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length });
    return out;
  }
  function sentenceOf(sents, pos) { return sents.find(s => pos >= s.start && pos < s.end) || { start: 0, end: 0 }; }
  function all(re, text) { re.lastIndex = 0; const out = []; let m; while ((m = re.exec(text))) { out.push(m); if (m[0] === '') re.lastIndex++; } return out; }
  function overlaps(a, b) { return a.start < b.end && b.start < a.end; }
  function fmtDate(d) { return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  const cap = s => (/[A-Z]/.test(s.slice(1)) ? s : s.charAt(0).toUpperCase() + s.slice(1));

  function resolveRelative(phrase, base) {
    if (!base) return null;
    const p = phrase.toLowerCase();
    let m;
    if (/day after tomorrow|pars?on? tak/.test(p)) return [fmtDate(addDays(base, 2))];
    if (/tomorrow|kal tak/.test(p)) return [fmtDate(addDays(base, 1))];
    if ((m = p.match(/(\d+)\s+din/))) return [fmtDate(addDays(base, +m[1]))];
    if (/agle hafte|next week/.test(p)) return ['the week of ' + fmtDate(addDays(base, 7 - base.getDay() + 1))];
    if (/is hafte|this week/.test(p)) return [fmtDate(addDays(base, (5 - base.getDay() + 7) % 7))];
    if (/agle mahine|next month/.test(p)) return [new Date(base.getFullYear(), base.getMonth() + 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })];
    if (/mahine ke end/.test(p)) return [fmtDate(new Date(base.getFullYear(), base.getMonth() + 1, 0))];
    if (/today|tonight/.test(p)) return [fmtDate(base)];
    if ((m = p.match(/(?:in|within)\s+(\d+|a|one|two|three)\s+(day|week|month)/))) {
      const n = { a: 1, one: 1, two: 2, three: 3 }[m[1]] || +m[1];
      const days = m[2] === 'day' ? n : m[2] === 'week' ? 7 * n : 30 * n;
      return [fmtDate(addDays(base, days))];
    }
    if (/end of (?:the |this )?month/.test(p)) return [fmtDate(new Date(base.getFullYear(), base.getMonth() + 1, 0))];
    if (/end of next month/.test(p)) return [fmtDate(new Date(base.getFullYear(), base.getMonth() + 2, 0))];
    if (/end of (?:the |this )?week/.test(p)) return [fmtDate(addDays(base, (5 - base.getDay() + 7) % 7))];
    const wd = WEEKDAYS.findIndex(w => p.includes(w) || new RegExp('\\b' + w.slice(0, 3) + '\\b').test(p));
    if (wd >= 0) {
      let diff = (wd - base.getDay() + 7) % 7; if (diff === 0) diff = 7;
      const first = addDays(base, diff);
      if (/next/.test(p)) return [fmtDate(first), fmtDate(addDays(first, 7))]; // "next Friday" is genuinely ambiguous
      return [fmtDate(first)];
    }
    return null;
  }

  // ---------- chat thread parsing ----------
  // Supports WhatsApp exports ("08/12/2026, 10:15 pm - Name: msg", "[08/12/26, 10:15:02 PM] Name: msg")
  // and simple "Client: / Me:" transcripts. Only the client's own words count as evidence.
  const WA = /^\s*\[?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4}),?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*[-–]?\s*([^:\n]{1,40}):\s?/i;
  const SIMPLE = /^\s*(client|customer|me|you|i|freelancer|designer|developer|agency)\s*[:\-–]\s?/i;
  const FREELANCER = /^(me|you|i|freelancer|designer|developer|agency)$/i;
  // "Rahul: …" style transcripts. Only counted as a chat when at least two different names speak,
  // and never for field labels such as "Budget:" or "Deadline:".
  const NAMED = /^\s*([A-Z][\w.'-]{1,20}(?: [A-Z][\w.'-]{1,20}){0,2})\s*:\s+(?=\S)/;
  const FIELD = /^(budget|deadline|timeline|pages?|note|notes|theme|colou?rs?|features?|scope|ps|p\.s|subject|re|fwd|requirements?|deliverables?|platform|price|cost|date|time|hi|hello|dear|thanks|regards|update|question|answer|q|a)$/i;
  function namedSpeakers(text) {
    const counts = new Map();
    for (const line of text.split('\n')) { const m = line.match(NAMED); if (m && !FIELD.test(m[1].trim()) && !WA.test(line)) counts.set(m[1].trim(), (counts.get(m[1].trim()) || 0) + 1); }
    return counts.size >= 2 ? new Set(counts.keys()) : null;
  }
  // "Client: … Me: … Client: …" pasted on ONE line: split at the inline speaker tags.
  const INLINE = /(?:^|(?<=[.!?]\s{1,3})|(?<=\s))(client|customer|me|you|freelancer|designer|developer|agency)\s*:\s/gi;
  function inlineThread(text) {
    const tags = [...text.matchAll(INLINE)];
    const kinds = new Set(tags.map(t => FREELANCER.test(t[1]) ? 'f' : 'c'));
    if (tags.length < 2 || kinds.size < 2) return null;
    const segs = [];
    if (tags[0].index > 0) segs.push({ start: 0, hend: 0, end: tags[0].index, speaker: null, isClient: true, date: null });
    tags.forEach((t, i) => segs.push({ start: t.index, hend: t.index + t[0].length, end: i + 1 < tags.length ? tags[i + 1].index : text.length, speaker: t[1], isClient: !FREELANCER.test(t[1]), date: null }));
    return { isThread: true, client: 'Client', segs };
  }
  function parseThread(text) {
    if (!/\n/.test(text.trim())) { const it = inlineThread(text); if (it) return it; }
    const named = namedSpeakers(text);
    const lines = []; const re = /[^\n]*(?:\n|$)/g; let m;
    while ((m = re.exec(text)) && m[0] !== '') lines.push({ start: m.index, text: m[0] });
    const segs = []; let cur = null, client = null, any = false;
    for (const ln of lines) {
      let h = ln.text.match(WA), speaker = null, date = null, hlen = 0;
      if (h) { speaker = h[4].trim(); let y = +h[3], d = +h[1], mo = +h[2]; if (y < 100) y += 2000; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; // US export (mm/dd)
        date = mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; hlen = h[0].length; }
      else if (named && (h = ln.text.match(NAMED)) && named.has(h[1].trim())) { speaker = h[1].trim(); hlen = h[0].length; }
      else if ((h = ln.text.match(SIMPLE))) { speaker = h[1]; hlen = h[0].length; }
      if (speaker) {
        any = true;
        if (!client && !FREELANCER.test(speaker)) client = speaker;
        const isClient = /^(client|customer)$/i.test(speaker) || (!FREELANCER.test(speaker) && speaker === client);
        cur = { start: ln.start, hend: ln.start + hlen, end: ln.start + ln.text.length, speaker, isClient, date };
        segs.push(cur);
      } else if (cur) cur.end = ln.start + ln.text.length;
      else { cur = { start: ln.start, hend: ln.start, end: ln.start + ln.text.length, speaker: null, isClient: true, date: null }; segs.push(cur); }
    }
    if (!any) return { isThread: false, client: null, segs: [{ start: 0, hend: 0, end: text.length, isClient: true, date: null }] };
    return { isThread: true, client, segs };
  }
  function mask(text, thread) {
    if (!thread.isThread) return text;
    const a = text.split('');
    for (const s of thread.segs) for (let i = s.start; i < s.end; i++)
      if ((!s.isClient || i < s.hend) && a[i] !== '\n') a[i] = ' ';
    return a.join('');
  }

  // ---------- main ----------
  // `parts`: start offsets of later client replies appended to the original request (see applyReply).
  function threadWithParts(text, parts) {
    const head = parseThread(text.slice(0, parts[0]));
    const segs = head.segs.map(g => ({ ...g }));
    if (!head.isThread) segs[0].end = parts[0];
    parts.forEach((p, k) => segs.push({ start: p, hend: p, end: k + 1 < parts.length ? parts[k + 1] : text.length, isClient: true, date: null, reply: true }));
    return { isThread: head.isThread, client: head.client, segs, replies: parts.length };
  }
  function analyze(text, opts = {}) {
    const parts = Array.isArray(opts.parts) ? opts.parts.filter(p => Number.isInteger(p) && p > 0 && p < text.length) : [];
    const thread = parts.length ? threadWithParts(text, parts) : parseThread(text);
    const inReply = pos => parts.length > 0 && pos >= parts[0];
    const T = mask(text, thread); // same length & offsets as text; freelancer lines + headers blanked
    const firstDate = (thread.segs.find(s => s.isClient && s.date) || {}).date;
    const msgDate = firstDate || opts.messageDate || null;
    const baseFor = pos => { const s = thread.segs.find(g => pos >= g.start && pos < g.end); const d = (s && s.date) || msgDate; return d ? new Date(d + 'T00:00:00') : null; };
    const msgIndex = pos => thread.segs.findIndex(g => pos >= g.start && pos < g.end);
    const sents = sentences(T);
    const items = [];
    let uid = 0;
    const push = (label, slot, m, extra = {}) => {
      const start = m.index, quote = m[0].replace(/[\s,;:]+$/, '');
      items.push(Object.assign({ id: 'i' + (++uid), label, slot, quote, start, end: start + quote.length, msg: msgIndex(start) }, extra));
    };
    const excluded = all(EXCLUDE, T).map(m => ({ start: m.index, end: m.index + m[0].length }));

    // Deliverable: earliest mention in the client's words decides the kind
    let kind = 'unknown';
    const dels = [];
    for (const [re, k] of DELIVERABLES) for (const m of all(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), T)) dels.push({ m, k });
    dels.sort((a, b) => a.m.index - b.m.index || b.m[0].length - a.m[0].length);
    const delSpans = [];
    for (const { m, k } of dels) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (delSpans.some(d => overlaps(d, span))) continue;
      const after = T.slice(span.end).match(/^[ \t]+for[ \t]+(?:my|our|a|an|the)[ \t]+[\w'-]+(?:[ \t]+(?!by\b|in\b|and\b|with\b|on\b|or\b|the\b|a\b|an\b|budget\b|deadline\b|timeline\b|price\b|cost\b|this\b|that\b|where\b|which\b|what\b|when\b|how\b|if\b|so\b|but\b|i\b|we\b|it\b|they\b|you\b|my\b|our\b|very\b|really\b|asap\b|urgently\b|quickly\b|please\b|soon\b|now\b|also\b|too\b)[\w'-]+)?/i);
      const mm = { index: m.index, 0: m[0] + (after ? after[0] : '') };
      delSpans.push({ start: span.start, end: span.start + mm[0].length, k });
      push('confirmed', 'deliverable', mm, { value: cap(mm[0].trim()), kind: k });
    }
    if (delSpans.length) kind = delSpans[0].k; // provisional; final job type is decided after the context pass

    // text of the previous chat message (e.g. the freelancer asked "What pages?")
    const prevSegText = pos => { const g = thread.segs.findIndex(x => pos >= x.start && pos < x.end); return g > 0 ? text.slice(thread.segs[g - 1].start, thread.segs[g - 1].end) : ''; };
    for (const m of all(SCOPE_COUNT, T)) push('confirmed', 'scope', m, { value: m[0] });
    for (const s of sents) {
      const seg = T.slice(s.start, s.end);
      const names = all(PAGE_NAMES, seg);
      if (names.length >= 2 && (/\bpages?\b/i.test(seg) || /\bpages?\b/i.test(prevSegText(s.start + names[0].index)))) { {
        const a = names[0].index, b = names[names.length - 1].index + names[names.length - 1][0].length;
        push('confirmed', 'scope', { index: s.start + a, 0: seg.slice(a, b) }, { value: 'Pages: ' + names.map(n => cap(n[0])).join(', ') }); } }
    }
    for (const m of all(FEATURES, T)) push('confirmed', 'features', m, { value: cap(m[0]) });
    for (const m of all(CONTENT_CLIENT, T)) push('confirmed', 'content', m, { value: 'Client supplies: ' + m[0].replace(/^.*?\b(send|provide|share|give|supply|upload|email|mail)\b\s*/i, '').trim() });
    for (const m of all(CONTENT_YOU, T)) push('confirmed', 'content', m, { value: 'Freelancer supplies the content' });
    for (const m of all(CONTENT_READY, T)) push('confirmed', 'content', m, { value: cap(m[0]) });
    for (const m of all(CONTENT_PASSIVE, T)) push('confirmed', 'content', m, { value: 'Client supplies: ' + m[0].split(/\s+(?:will|would|is)\s/)[0] });
    for (const m of all(CONTENT_HI, T)) { const q = m[0].replace(/^\s+/, ''); push('confirmed', 'content', { index: m.index + (m[0].length - q.length), 0: q }, { value: 'Client supplies: ' + q.replace(/\b(main|mai|hum|ham)\b/gi, '').replace(/\s?(bhej|de|send kar|provide kar|share kar)\s?\w+$/i, '').replace(/\s+/g, ' ').trim() }); }
    for (const m of all(CONTENT_DEV, T)) { const q = m[0].replace(/^\s+/, ''); push('confirmed', 'content', { index: m.index + (m[0].length - q.length), 0: q }, { value: 'Client supplies: ' + q.replace(/(मैं|हम)\s*/g, '').replace(/\s?(भेज|दे)\s?\S+$/u, '').trim() }); }
    for (const m of all(hw('\\d+\\s*(?:पेज|पेजों|पन्ने|स्क्रीन|पोस्ट|वीडियो|लोगो|डिज़ाइन|विकल्प|ऑप्शन)'), T)) push('confirmed', 'scope', m, { value: m[0] });
    for (const m of all(hw('लॉगिन|पेमेंट गेटवे|पेमेंट|ऑनलाइन पेमेंट|बुकिंग|कार्ट|सर्च|गैलरी|संपर्क फॉर्म|कॉन्टैक्ट फॉर्म|ऑनलाइन ऑर्डर|नोटिफिकेशन|एडमिन पैनल|व्हाट्सएप बटन'), T)) push('confirmed', 'features', m, { value: m[0] });
    for (const m of all(hw('एंड्रॉइड|एंड्रॉयड|आईओएस|इंस्टाग्राम|यूट्यूब|वर्डप्रेस|शॉपिफाई'), T)) push('confirmed', 'platform', m, { value: m[0] });
    for (const m of all(hw('\\d+\\s*(?:बार\\s*)?(?:बदलाव|रिविज़न|रिविजन|चेंज)'), T)) push('confirmed', 'revisions', m, { value: m[0] });
    for (const m of all(DESIGN_CONF, T)) push('confirmed', 'design', m, { value: m[0].trim() });
    for (const m of all(RESP, T)) push('confirmed', 'responsibilities', m, { value: cap(m[0]) });
    for (const m of all(OWNERSHIP, T)) push('confirmed', 'ownership', m, { value: cap(m[0]) });
    const contentYou = all(CONTENT_YOU, T).map(m => ({ start: m.index, end: m.index + m[0].length }));
    const DELEG = /\b(?:aap|ap)\s+(?:dekh lo|decide kar lo|decide karo)\b/i;
    for (const m of all(PROVIDER_TASK, T).concat(all(PROVIDER_TASK_HI, T))) {
      if (contentYou.some(c => overlaps(c, { start: m.index, end: m.index + m[0].length })) || DELEG.test(m[0])) continue;
      const task = m[0].replace(/^(?:you|u|aap|ap|tum|aapko|apko|tumhe)\s+(?:will|would|need to|have to|should|must|can|please)?\s*(?:also\s+)?/i, '').trim();
      push('confirmed', 'responsibilities', m, { value: 'Freelancer does: ' + task, role: 'provider_does' });
    }
    for (const m of all(PAY_METHOD, T)) {
      const sn = sentenceOf(sents, m.index), seg = T.slice(sn.start, sn.end);
      if (/\b(gateway|checkout|customers?|users?|buyers?|accept|integrat\w*|online pay\w*)\b/i.test(seg)) continue; // a feature of the product
      push('confirmed', 'budget', m, { value: 'Payment method: ' + ({ upi: 'UPI', neft: 'NEFT', imps: 'IMPS', rtgs: 'RTGS', gpay: 'GPay', paytm: 'Paytm', phonepe: 'PhonePe', paypal: 'PayPal' }[m[0].toLowerCase().replace(/\s+/g, '')] || cap(m[0])) });
    }
    for (const m of all(REVISIONS, T)) push('confirmed', 'revisions', m, { value: m[0] });
    for (const m of all(DONE, T)) push('confirmed', 'done', m, { value: cap(m[0]) });
    for (const m of all(PLATFORM, T)) push('confirmed', 'platform', m, { value: cap(m[0]) });

    const BUDGET_CUE = /\b(budget|pay|paying|price|pricing|cost|rate|charges?|fees?|quote|amount|rs|inr|rupees)\b|₹|बजट|पैसे|कीमत/i;
    const prevText = pos => { const g = thread.segs.findIndex(x => pos >= x.start && pos < x.end); return g > 0 ? text.slice(thread.segs[g - 1].start, thread.segs[g - 1].end) : ''; };
    const amounts = all(AMOUNT, T).concat(all(BUDGET_NUM, T).map(m => { const i = m[0].lastIndexOf(m[1]); return { index: m.index + i, 0: m[1] }; }))
      .concat(all(hw('(?:₹\\s?)?\\d[\\d,]*\\s*(?:हज़ार|हजार|लाख)'), T))
      .concat(all(/\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakhs?|lacs?)\b/gi, T).filter(m => { const s = sentenceOf(sents, m.index); return BUDGET_CUE.test(T.slice(s.start, s.end)) || BUDGET_CUE.test(prevText(m.index)) || inReply(m.index); }));
    // approximate or capped amounts keep their qualifier in the quote ("under 5k", "around 30k", "up to 8,000 max")
    const APPROX_AMT = /\b(?:around|about|approx(?:imately)?\.?|roughly|under|below|less than|within|up ?to|max(?:imum)?|not more than|at most|lagbhag|takreeban|(?:do not|don'?t|not to|should not|shouldn'?t|must not|please do not)\s+(?:cross|exceed|go (?:above|beyond|over))|not exceed|लगभग|करीब)\s*(?:₹|rs\.?\s?|inr\s?)?\d[\d,]*(?:\.\d+)?\s*(?:k|lakhs?|lacs?|thousand|hazaar|hazar|हज़ार|हजार|लाख|rupees|rs)?(?:\s*(?:max(?:imum)?|tak|तक))?(?![\w\d])/gi;
    for (const m of all(/\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakhs?|lacs?|thousand|hazaar|hazar|rupees|rs)\s*(?:max(?:imum)?|tak|approx\.?)(?![\w])|(?:₹\s?)?\d[\d,]*\s*(?:हज़ार|हजार|लाख)\s*तक/giu, T))
      amounts.push(Object.assign([m[0]], { index: m.index, approx: true }));
    for (const m of all(APPROX_AMT, T)) {
      const s = sentenceOf(sents, m.index), seg = T.slice(s.start, s.end), after = T.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/^\s*(?:days?|weeks?|months?|hours?|hrs?|mins?|minutes?|words?|pages?|screens?|posts?|videos?|products?|items?|people|users?|seconds?|secs?|%)/i.test(after)) continue;
      const hasUnit = /(?:k|lakhs?|lacs?|thousand|hazaar|hazar|हज़ार|हजार|लाख|rupees|rs|₹)/i.test(m[0]);
      if (!hasUnit && !BUDGET_CUE.test(seg) && !BUDGET_CUE.test(T.slice(Math.max(0, s.start - 120), s.start)) && !/max|tak|तक/i.test(m[0])) continue;
      amounts.push(Object.assign([m[0]], { index: m.index, approx: true }));
    }
    const capWord = q => /\b(under|below|less than|within|up ?to|max|not more|at most|cross|exceed|tak)\b|तक/i.test(q);
    for (const m of amounts) push('confirmed', 'budget', m, { value: m[0].replace(/[\s,;:]+$/, ''), amount: true, approx: !!m.approx, qualifier: m.approx ? (capWord(m[0]) ? 'max' : 'target') : 'exact', note: m.approx ? (capWord(m[0]) ? 'Upper limit (hard cap).' : 'Approximate target — confirm the exact figure.') : undefined });
    for (const m of all(/\b(?:\d{1,3}\s?%\s*(?:advance|upfront|in advance|on delivery|after delivery|on completion)|advance payment|half (?:in )?advance|pay(?:ment)? (?:on|after) delivery|milestone payments?|(?:the )?(?:rest|remaining|balance)(?: amount| payment)? (?:on|after|at) (?:delivery|completion|launch|handover)|(?:baaki|baki) (?:payment )?delivery (?:pe|par|ke baad)|in (?:two|2|three|3) (?:installments|instalments|parts))\b/gi, T))
      push('confirmed', 'budget', m, { value: 'Payment terms: ' + m[0] });

    for (const m of all(ABS_DATE, T).concat(all(hw(`\\d{1,2}\\s*(?:${HI_MONTH})(?:\\s*\\d{4})?`), T))) {
      const s = sentenceOf(sents, m.index), seg = T.slice(s.start, s.end);
      if (NOT_DEADLINE.test(seg) && !/\b(by|before|deadline|due|ready|deliver)\b|तक/i.test(seg)) continue;
      if (DEADLINE_CUE.test(seg)) push('confirmed', 'deadline', m, { value: m[0], date: true });
      else push('unclear', 'deadline', m, { cat: 'datecheck', note: 'A date is mentioned, but not clearly as the deadline.' });
    }
    const APPROX_DATE = new RegExp(`\\b(?:(?:by|before|till|until|around|in|within|mid|early|late|end of|start of|beginning of|(?:first|second|third|last) week of)[\\s-]+(?:the\\s+)?(?:month of\\s+)?)+${MONTH}(?![a-z])(?:\\s+\\d{4})?|\\b(?:before|by|till|until|after|around)\\s+(?:the\\s+)?(?:diwali|deepawali|holi|eid|christmas|xmas|new year|navratri|durga puja|pongal|onam|raksha bandhan|rakhi|independence day|republic day|valentine'?s day|black friday|festive season|wedding season|exams?|board exams?|admissions?)\\b|\\b(?:end of (?:the |this )?year|year[- ]end|before (?:the )?(?:month|year) ends)\\b`, 'gi');
    for (const m of all(APPROX_DATE, T)) {
      if (/^(?:in|by|till|until|before)\s+\w+$/i.test(m[0]) && all(ABS_DATE, m[0]).length) continue; // "by 20 Jan" is an exact date
      const s = sentenceOf(sents, m.index), seg = T.slice(s.start, s.end);
      if (NOT_DEADLINE.test(seg) && !/\b(by|before|ready|deliver|deadline)\b/i.test(seg)) continue;
      push('unclear', 'deadline', m, { cat: 'approxdate', note: 'Approximate timing — needs an exact date.' });
    }
    for (const m of all(REL_DATE, T).concat(all(hw('कल तक|परसों तक|अगले हफ़्ते|अगले हफ्ते|इस हफ़्ते|इस हफ्ते|अगले महीने|\\d+\\s*दिन(?:ों)?\\s*(?:में|के अंदर)'), T))) {
      const q = m[0];
      { const s0 = sentenceOf(sents, m.index); if (NOT_DEADLINE.test(T.slice(s0.start, s0.end)) && !/\b(by|before|ready|deliver|deadline)\b/i.test(T.slice(s0.start, s0.end))) continue; }
      if (/^(?:mon|tue|wed|thu|fri|sat|sun)$/i.test(q.trim())) continue; // bare abbreviations are too risky
      const res = resolveRelative(q, baseFor(m.index));
      const s = sentenceOf(sents, m.index), seg = T.slice(s.start, s.end);
      if (DEADLINE_CUE.test(seg) || /^(by|before|till|until|within|in)\b|tak$|तक$/i.test(q)) push('confirmed', 'deadline', m, { value: q + (res ? ` (≈ ${res.join(' or ')})` : ''), relative: true });
      push('unclear', 'deadline', m, { cat: 'reldate', resolved: res, note: res ? (res.length > 1 ? `Could mean ${res.join(' or ')}.` : `Resolves to ${res[0]} from the message date — confirm.`) : 'Relative date — depends on when the message was sent.' });
    }

    // Vague terms
    const vague = [];
    const EXTRA = (opts.extraVague || []).filter(x => x && x.term && x.term.length > 1).map(x => [new RegExp('(?<![\\p{L}\\p{N}])(' + x.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\p{L}\\p{N}])', 'giu'), x.cat || 'quality', x.slot || 'design']);
    for (const [re, cat, slot] of VAGUE.concat(EXTRA)) for (const m of all(re, T)) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (excluded.some(e => overlaps(e, span))) continue;
      vague.push({ start: span.start, end: span.end, cat, slot });
    }
    for (const m of all(LIKE_BRAND, T).concat(all(BRAND_HI, T))) vague.push({ start: m.index, end: m.index + m[0].length, cat: 'likeref', slot: kind === 'design' ? 'design' : 'features', ref: cap(m[1] || m[0].replace(/\s*(जैसा|जैसी|जैसे)$/u, '')) });
    for (const m of all(LIKE_REF, T)) {
      if (/^(this|that|these|those|it|the)$/i.test(m[1])) continue;
      vague.push({ start: m.index, end: m.index + m[0].length, cat: 'likeref', slot: kind === 'design' ? 'design' : 'features', ref: m[1] });
    }
    for (const m of all(/\b[a-z]{5,14}\b/gi, T)) {
      const w = m[0].toLowerCase(); if (FUZZY_OK.has(w) || FUZZY[w] || Object.keys(FUZZY).some(t => w.startsWith(t))) continue;
      for (const [target, cat] of Object.entries(FUZZY)) {
        if (Math.abs(target.length - w.length) > 2 || w[0] !== target[0]) continue;
        const d = osa(w, target);
        if (d > 0 && d <= (target.length >= 8 ? 2 : 1)) { vague.push({ start: m.index, end: m.index + m[0].length, cat, slot: cat === 'urgency' ? 'deadline' : cat === 'budget' ? 'budget' : 'design', typo: target }); break; }
      }
    }
    vague.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged = [];
    for (const v of vague) {
      const prev = merged[merged.length - 1];
      if (prev && v.start < prev.end) continue;
      if (prev && /^\s*(?:और|aur)\s*$/i.test(T.slice(prev.end, v.start)) && v.cat !== 'likeref' && prev.cat !== 'likeref' && v.cat !== 'urgency' && prev.cat !== 'urgency') { prev.end = v.end; prev.cats.push(v.cat); continue; }
      if (prev && /^\s*(?:and|,|&|or|\s)\s*$/i.test(T.slice(prev.end, v.start)) && !['likeref', 'urgency', 'uncertain', 'delegated'].includes(v.cat) && !['likeref', 'urgency', 'uncertain', 'delegated'].includes(prev.cat)) { prev.end = v.end; prev.cats.push(v.cat); continue; }
      merged.push(Object.assign({ cats: [v.cat] }, v));
    }
    const hasAmount = amounts.length > 0;
    for (const v of merged) {
      const s = sentenceOf(sents, v.start), seg = T.slice(s.start, s.end), after = T.slice(v.end, s.end);
      if (v.cat === 'urgency' && (all(ABS_DATE, seg).length || all(REL_DATE, seg).length)) continue;
      if (v.cat === 'budget' && hasAmount && !/flexible|open|no issue/i.test(T.slice(v.start, v.end))) continue;
      SCOPE_COUNT.lastIndex = 0;
      if (v.cat === 'simple' && v.cats.length === 1 && (SCOPE_COUNT.test(after) || /:\s*\w+|\w+,\s*\w+,?\s*(?:and)?\s*\w+/.test(after))) { SCOPE_COUNT.lastIndex = 0; continue; }
      SCOPE_COUNT.lastIndex = 0;
      const cat = v.cats.includes('style') ? 'style' : v.cat;
      push('unclear', cat === 'style' ? 'design' : v.slot, { index: v.start, 0: text.slice(v.start, v.end) }, { cat, ref: v.ref, note: v.typo ? `Possibly a misspelling of '${v.typo}'.` : undefined });
    }

    // De-duplicate
    const seen = new Set();
    let deduped = items.filter(it => { const k = it.label + it.slot + it.start + ':' + it.end; if (seen.has(k)) return false; seen.add(k); return true; });
    const pageSpans = deduped.filter(it => it.slot === 'scope' && /^Pages:/.test(it.value || ''));
    // "We will send photos, logo and price list": the logo is the client's material, not the thing to build
    const supplied = deduped.filter(it => it.slot === 'content' && it.label === 'confirmed');
    const SUPPLY = /\b(?:i|we)\s*(?:'ll|will|can|shall|would)?\s+(?:send|provide|share|give|supply|upload|email)\b/i;
    deduped = deduped.filter(it => !(it.slot === 'deliverable' && (supplied.some(c => overlaps(c, it)) || SUPPLY.test(T.slice(sentenceOf(sents, it.start).start, it.start)))));
    let final = deduped.filter(it => !(it.label === 'confirmed' && deduped.some(o => o !== it && o.label === 'confirmed' && o.slot === it.slot && o.start <= it.start && o.end >= it.end && (o.end - o.start) > (it.end - it.start))))
      .filter(it => !(it.label === 'confirmed' && deduped.some(o => o.label === 'unclear' && o.cat === 'likeref' && o.slot === it.slot && overlaps(o, it))))
      .filter(it => !(it.slot === 'features' && pageSpans.some(p => overlaps(p, it))))
      .filter(it => !(it.slot === 'budget' && it.amount && deduped.some(o => o !== it && o.slot === 'budget' && o.amount && overlaps(o, it) && (o.end - o.start) > (it.end - it.start))));

    // ---------- Context pass: negation, later/optional, either-or choices, uncertainty, delegation ----------
    // Works on clauses of the client's own words; it only re-labels items, it never creates new text.
    const CUT = /[.!?\n।;,]|\s(?:but|lekin|par|magar|however|whereas|except)\s|\s(?:लेकिन|पर|मगर)\s/giu;
    const cuts = all(CUT, T).map(m => ({ s: m.index, e: m.index + m[0].length }));
    const clauseOf = (a, b) => ({ start: Math.max(0, ...cuts.filter(c => c.e <= a).map(c => c.e)), end: Math.min(T.length, ...cuts.filter(c => c.s >= b).map(c => c.s)) });
    const NEG_PRE = /(?:^|[^\p{L}])(?:no|not|don'?t|do not|doesn'?t|does not|won'?t|will not|without|never|nahi|nahin|nai|mat|bina|na|नहीं|मत|बिना|ना)(?![\p{L}'])(?![^\p{L}]*(?:sure|idea|only|just|yet|know)\b)/iu;
    const NEG_POST = /^[^\n]{0,30}?(?:\b(?:not needed|not required|not necessary|not wanted|not a priority|isn'?t needed|is not needed|are not needed|aren'?t needed|nahi chahiye|nahin chahiye|nai chahiye|ki (?:zarurat|zaroorat|jarurat|jaroorat) nahi|nahi hona|mat (?:dalo|daalna|karo)|nahi|nahin)\b|नहीं चाहिए|की ज़रूरत नहीं|की जरूरत नहीं|नहीं)/iu;
    const UNSURE = /\b(?:not sure|no idea|don'?t know(?: yet)?|maybe|might|possibly|probably|perhaps|shayad|pata nahi|if possible|agar ho sake)\b|पता नहीं|शायद/iu;
    const FUTURE = /\b(?:later|later on|in (?:the )?future|future me(?:in)?|phase\s*(?:2|ii|two)|second phase|next phase|baad (?:me|mein)|aage chal(?:kar| ke)|next version|v2|eventually|optional|nice to have|if budget allows|after launch|down the line)\b|बाद में|भविष्य में/iu;
    const DELEGATE = /\b(?:up ?to you|your choice|your call|you decide|whatever you|as you (?:wish|like|think)|leave it to you|aap dekh lo|aap decide|jo aapko (?:theek|thik|sahi) lage|kuch bhi chalega|anything works)\b|आप देख लो|जो आपको ठीक लगे|कुछ भी चलेगा/iu;
    const CHOICE_GAP = /^\s*,?\s*(?:or|ya|या|or maybe|ya phir|ya fir|vs\.?|versus|or else)\s+(?:maybe\s+|else\s+)?(?:an?\s+|the\s+|ek\s+)?$/iu;
    const ctxSlots = ['features', 'platform', 'deliverable', 'design', 'scope'];
    for (const slot of ['deliverable', 'platform']) { // either-or choices
      const xs = final.filter(it => it.slot === slot && it.label === 'confirmed').sort((a, b) => a.start - b.start);
      for (let k = 1; k < xs.length; k++) if (CHOICE_GAP.test(T.slice(xs[k - 1].end, xs[k].start))) for (const it of [xs[k - 1], xs[k]]) {
        it.label = 'unclear'; it.cat = 'choice'; it.others = xs.filter(o => o !== it && Math.abs(o.start - it.start) < 80).map(o => o.quote); it.note = 'Client gave alternatives — which one?';
      }
    }
    for (const it of final) {
      if (it.label !== 'confirmed' || !ctxSlots.includes(it.slot)) continue;
      const c = clauseOf(it.start, it.end), pre = T.slice(c.start, it.start), post = T.slice(it.end, c.end);
      const sent = sentenceOf(sents, it.start), sentence = T.slice(sent.start, sent.end);
      if (it.slot === 'design' && DELEGATE.test(T.slice(c.start, c.end))) { it.label = 'drop'; continue; }
      if (it.slot === 'deliverable' && /^\s+(?:features?|pages?|screens?|sections?|functions?)\b/i.test(post)) continue; // "no app features" negates the features, not the app
      if (it.slot !== 'scope' && !UNSURE.test(pre) && (NEG_PRE.test(pre) || NEG_POST.test(post))) { it.label = 'excluded'; it.note = 'Client said this is NOT needed.'; continue; }
      if (FUTURE.test(sentence) && it.slot !== 'design') { it.label = 'unclear'; it.cat = 'future'; it.note = 'Mentioned as later / optional — confirm if it is part of this project.'; continue; }
      if (UNSURE.test(pre) || UNSURE.test(post)) { it.label = 'unclear'; it.cat = 'uncertain'; it.note = 'Client sounded unsure about this.'; }
    }
    final = final.filter(it => it.label !== 'drop');
    // "Payment via UPI, 50% advance": the client paying the freelancer, not a payment feature of the product
    const CLIENT_PAYS = /\b(?:advance|upfront|on delivery|after delivery|installments?|instalments?|milestones?|i will pay|we will pay|i'?ll pay|we'?ll pay|karunga|karungi|karenge|kar dunga|kar denge|denge|dunga)\b/i;
    final = final.filter(it => {
      if (it.slot !== 'features' || !/^pay(?:ments?)?$/i.test(it.quote)) return true;
      const sn = sentenceOf(sents, it.start), seg = T.slice(sn.start, sn.end);
      if (/\b(gateway|checkout|customers?|users?|buyers?|accept|online)\b/i.test(seg)) return true;
      return !(CLIENT_PAYS.test(seg) || all(PAY_METHOD, seg).length);
    });
    // Exceptions. "No login needed except for the admin": login is excluded, but admin login is wanted.
    // "All pages except the blog": the blog is left out. "No features except login": login is wanted.
    const EXC_WORD = /\b(?:except|other than|apart from|but not|siwaay|siway)\b/i;
    const EXC_AFTER = /^\s*(?:is\s+|are\s+)?(?:needed|required|wanted|necessary)?\s*,?\s*(?:except|other than|apart from|but not|siwaay|siway)\s+(?:for\s+)?(?:the\s+|our\s+|my\s+)?([\p{L}][\p{L}\s-]{1,30}?)(?=[.!?,;\n]|\s+(?:and|but|or)\s|$)/iu;
    const EXC_BEFORE = /\b(?:except|other than|apart from|but not|siwaay|siway)\s+(?:for\s+)?(?:the\s+)?$/i;
    const negBeforeExcept = it => {
      const pre = T.slice(Math.max(0, it.start - 60), it.start), k = pre.search(/\b(?:except|other than|apart from|siwaay|siway)\b(?![^]*\b(?:except|other than|apart from|siwaay|siway)\b)/i);
      return k >= 0 && NEG_PRE.test(pre.slice(0, k).split(/[.!?\n]/).pop());
    };
    for (const it of final.slice()) {
      if (it.label === 'excluded' && ['features', 'platform', 'scope'].includes(it.slot)) {
        const m = EXC_AFTER.exec(T.slice(it.end, it.end + 60));
        if (!m) continue;
        const lead = m[0].search(EXC_WORD), q = m[0].slice(lead).replace(/\s+$/, ''), who = m[1].trim();
        it.value = `${it.value || cap(it.quote)} — except ${who}`;
        it.note = `Not needed, except ${who}.`;
        final.push({ id: 'x' + it.id, label: 'confirmed', slot: it.slot, quote: q, start: it.end + lead, end: it.end + lead + q.length, msg: it.msg, value: `${cap(it.quote)} only for ${who}`, note: `The client excluded ${it.quote} in general but wants it for ${who}.` });
      } else if (it.label === 'confirmed' && ['features', 'platform'].includes(it.slot)) {
        if (EXC_BEFORE.test(T.slice(Math.max(0, it.start - 25), it.start)) && !negBeforeExcept(it)) { it.label = 'excluded'; it.note = 'Named as an exception — not wanted.'; }
      } else if (it.label === 'confirmed' && it.slot === 'deliverable') {
        if (EXC_BEFORE.test(T.slice(Math.max(0, it.start - 25), it.start)) && !negBeforeExcept(it)) { it.slot = 'scope'; it.label = 'excluded'; it.value = cap(it.quote); it.note = 'Named as an exception — not wanted.'; }
      }
    }
    // inside "whatever you think is best" the vague word is part of the delegation, not a separate requirement
    final = final.filter(it => !(it.label === 'unclear' && ['style', 'quality'].includes(it.cat) && DELEGATE.test(T.slice(sentenceOf(sents, it.start).start, sentenceOf(sents, it.start).end))));
    // a standalone "maybe" / "not sure" is redundant once an item in the same sentence carries that context
    final = final.filter(it => !(it.cat === 'uncertain' && it.label === 'unclear' && !SLOT_NAME[it.slot + '_'] && final.some(o => o !== it && ['future', 'choice', 'uncertain'].includes(o.cat) && o.slot !== it.slot && sentenceOf(sents, o.start).start === sentenceOf(sents, it.start).start)) &&
      !(it.cat === 'uncertain' && final.some(o => o !== it && (o.cat === 'future' || o.cat === 'choice') && sentenceOf(sents, o.start).start === sentenceOf(sents, it.start).start)));
    // final job type: earliest deliverable the client actually confirmed
    const dl = final.filter(it => it.slot === 'deliverable');
    const firm = dl.find(it => it.label === 'confirmed') || dl.find(it => it.label === 'unclear') || null;
    kind = firm ? firm.kind : 'unknown';
    final = final.filter(it => !((SKIP[kind] || []).includes(it.slot) && it.label !== 'unclear'));

    // Conflicts: two different deadlines / amounts. Same message => both Unclear. Later message => newer wins.
    for (const slot of ['deadline', 'budget']) {
      const vals = final.filter(it => it.label === 'confirmed' && it.slot === slot && (slot === 'budget' ? it.amount && !it.approx : it.date));
      const norm = v => v.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (new Set(vals.map(v => norm(v.quote))).size < 2) continue;
      const lastMsg = Math.max(...vals.map(v => v.msg));
      // "Budget 20k. Actually 25k" — an explicit correction inside one message: the corrected value wins
      const CORRECTION = /\b(actually|sorry|correction|instead|rather|change (?:it|that) to|make it|update|revised|nahi nahi|matlab)\b|दरअसल|माफ़ कीजिए/i;
      const sortedV = vals.slice().sort((a, b) => a.start - b.start);
      for (let k = 1; k < sortedV.length; k++) {
        const s0 = sentenceOf(sents, sortedV[k].start);
        if (sortedV[k].msg === sortedV[k - 1].msg && CORRECTION.test(T.slice(s0.start, sortedV[k].start)))
          for (let q = 0; q < k; q++) if (sortedV[q].msg === sortedV[k].msg && sortedV[q].label === 'confirmed') { sortedV[q].label = 'superseded'; sortedV[q].note = 'Corrected later in the same message.'; }
      }
      const live = o => o.label !== 'superseded';
      for (const v of vals) {
        if (!live(v)) continue;
        if ((thread.isThread || parts.length) && v.msg < lastMsg) { v.label = 'superseded'; v.note = parts.length && inReply(vals.find(o => o.msg === lastMsg).start) ? 'Replaced by the client\'s reply.' : 'Replaced by a later client message.'; }
        else if (vals.filter(o => o.msg === v.msg && live(o)).length > 1 && new Set(vals.filter(o => o.msg === v.msg && live(o)).map(o => norm(o.quote))).size > 1) { v.label = 'unclear'; v.cat = 'conflict'; v.others = vals.filter(o => o !== v && o.msg === v.msg && live(o)).map(o => o.quote); v.note = 'Conflicts with: ' + v.others.map(q => `“${q}”`).join(', '); }
      }
    }
    // Client replies: a later answer replaces or settles what the earlier message left open.
    if (parts.length) {
      const norm = q => q.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      for (const it of final) {
        if (it.label === 'superseded' || inReply(it.start)) continue;
        const later = final.filter(o => o !== it && o.msg > it.msg && o.slot === it.slot && o.label !== 'superseded');
        if (!later.length) continue;
        if (it.label === 'unclear') {
          const ans = later.find(o => o.label === 'confirmed' || o.label === 'excluded');
          if (ans) { it.label = 'resolved'; it.note = `Answered in the client's reply: “${ans.quote}”`; }
        } else if (it.label === 'confirmed' || it.label === 'excluded') {
          // same thing, opposite answer ("login" confirmed, then "no login"), or a new count for the same scope
          const flip = later.find(o => (o.label === 'confirmed' || o.label === 'excluded') && o.label !== it.label && norm(o.quote) === norm(it.quote));
          const recount = it.slot === 'scope' && /\d/.test(it.quote) && later.find(o => o.label === 'confirmed' && /\d/.test(o.quote));
          const rerev = it.slot === 'revisions' && later.find(o => o.label === 'confirmed');
          const by = flip || recount || rerev;
          if (by) { it.label = 'superseded'; it.note = `Replaced by the client's reply: “${by.quote}”`; }
        }
      }
    }
    // Unclear wording later answered by a concrete value (e.g. "ASAP" ... later "by 20 Jan")
    for (const it of final) {
      if (it.label !== 'unclear' || !['urgency', 'budget', 'flexible', 'reldate', 'approxdate'].includes(it.cat)) continue;
      const ans = final.find(o => o.label === 'confirmed' && o.slot === it.slot && (o.date || o.amount) && o !== it);
      if (ans) { it.label = 'resolved'; it.note = `Answered: “${ans.quote}”`; }
    }

    // ---- QUOTE VERIFIER: an item without a verbatim source cannot exist ----
    const verified = []; let dropped = 0;
    for (const it of final) {
      const ok = text.slice(it.start, it.end) === it.quote && T.slice(it.start, it.end) === it.quote; // must be the client's words
      if (ok) { it.verified = true; verified.push(it); } else dropped++;
    }
    verified.sort((a, b) => a.start - b.start);
    const applicable = SLOTS.filter(s => !(SKIP[kind] || []).includes(s.id));
    const missing = applicable.filter(s => !verified.some(it => it.label === 'confirmed' && it.slot === s.id))
      .map(s => ({ id: 'm-' + s.id, label: 'missing', slot: s.id }));
    return { text, kind, items: verified, missing, slots: applicable, dropped, messageDate: msgDate, thread: { isThread: thread.isThread, client: thread.client, messages: thread.segs.filter(s => s.isClient).length, replies: parts.length }, parts };
  }

  function finalizeMissing(r) {
    r.missing = r.slots.filter(s => !r.items.some(it => it.label === 'confirmed' && it.slot === s.id)).map(s => ({ id: 'm-' + s.id, label: 'missing', slot: s.id }));
    return r;
  }
  // When should the rules ask for help? (rules-first, AI-fallback)
  function confidence(r) {
    const reasons = [];
    const words = (r.text.match(/[\p{L}\p{M}]+/gu) || []).length;
    if (r.kind === 'unknown') reasons.push('Could not tell what is being made');
    if (/[\u0900-\u097F]/.test(r.text) && r.items.length < 3) reasons.push('Hindi text with few rule matches');
    const hits = r.items.length;
    if (words > 35 && hits < 3) reasons.push(`Long request (${words} words) but only ${hits} rule matches`);
    else if (words > 80 && hits / words < 0.05) reasons.push('Few rule matches for the length of the request');
    return { low: reasons.length > 0, reasons };
  }
  // Merge AI candidates. Each must be an exact substring of the CLIENT's words, or it is blocked.
  const LABELS = ['confirmed', 'unclear', 'excluded'], CATS = ['style', 'quality', 'urgency', 'flexible', 'simple', 'quantity', 'budget', 'revisions', 'likeref', 'reldate', 'datecheck', 'conflict', 'future', 'choice', 'uncertain', 'delegated', 'approxdate', 'other'];
  function mergeAI(r, cands) {
    const T = mask(r.text, parseThread(r.text)); let added = 0, blocked = 0, uid = 0;
    for (const c of Array.isArray(cands) ? cands : []) {
      if (!c || typeof c.quote !== 'string' || !SLOT_NAME[c.slot] || !LABELS.includes(c.label)) { blocked++; continue; }
      const quote = c.quote.trim(); if (quote.length < 2 || quote.length > 160) { blocked++; continue; }
      let i = -1, from = 0, pos;
      while ((pos = T.indexOf(quote, from)) >= 0) { if (r.text.slice(pos, pos + quote.length) === quote) { i = pos; break; } from = pos + 1; }
      if (i < 0) { blocked++; continue; }
      const span = { start: i, end: i + quote.length };
      if (r.items.some(o => o.slot === c.slot && overlaps(o, span))) continue; // rules already have it
      if (!r.slots.some(s => s.id === c.slot)) continue;
      r.items.push({ id: 'ai' + (++uid), label: c.label, slot: c.slot, quote, start: i, end: i + quote.length, value: typeof c.value === 'string' ? c.value.slice(0, 120) : undefined, cat: CATS.includes(c.cat) ? c.cat : (c.label === 'unclear' ? 'other' : undefined), verified: true, ai: true });
      added++;
    }
    r.items.sort((a, b) => a.start - b.start);
    r.ai = { added, blocked };
    if (r.kind === 'unknown') { // let a verified AI deliverable decide the job type (via its English value)
      const d = r.items.find(it => it.ai && it.slot === 'deliverable' && it.label === 'confirmed' && it.value);
      if (d) for (const [re, k] of DELIVERABLES) { re.lastIndex = 0; if (re.test(d.value)) { r.kind = k; r.slots = SLOTS.filter(s => !(SKIP[k] || []).includes(s.id)); r.items = r.items.filter(it => r.slots.some(s => s.id === it.slot)); break; } }
    }
    return finalizeMissing(r);
  }

  const clientView = text => mask(text, parseThread(text));

  // Exposed for the demo "tamper test": feed a fabricated item through the same verifier.
  function verify(result, item) { return result.text.slice(item.start, item.end) === item.quote && mask(result.text, parseThread(result.text)).slice(item.start, item.end) === item.quote; }

  // ---------- questions ----------
  const MISSING_Q = {
    deliverable: () => 'What exactly do you need me to make (website, app, logo, content, video…)?',
    scope: k => ({ service: 'Which channels, and for how long (e.g. 3 months)? How many posts/campaigns?', web: 'How many pages do you need, and which ones (e.g. Home, About, Services, Contact)?', app: 'Which screens do you need, and roughly how many?', design: 'How many initial concepts/options would you like to see?', content: 'How many pieces do you need, and roughly how long each (word count)?', video: 'How many videos, and what length for each?' }[k] || 'How big is the job — how many pages, screens or items?'),
    features: k => k === 'app' ? 'What must the app do — e.g. login, search, cart, payments, order tracking, notifications?' : 'What must it do — e.g. contact form, booking, payments, login, admin panel?',
    content: () => 'Who will provide the text, images and logo — you or me?',
    design: () => 'Do you have a style in mind — brand colours, fonts, or 2–3 reference examples you like?',
    responsibilities: () => 'Who on your side will review and give final approval?',
    deadline: () => 'What is the exact deadline, and do you need anything earlier (milestones)?',
    budget: () => 'What budget do you have in mind, and how would you like to handle payment (e.g. advance + on delivery)?',
    revisions: () => 'How many rounds of revisions should be included?',
    done: k => ({ service: 'How will we measure success — leads, traffic, followers or sales? Any target number?', web: 'When do we call it done — live on your domain, or handed over as files?', app: 'Is it done when it is live on the Play Store/App Store, or when you receive a working build?', design: 'Which final file formats do you need (e.g. PNG, SVG, PDF, source file)?', content: 'In what form should the final content be delivered (Google Doc, published on your site, SEO-ready)?', video: 'What final format and resolution do you need?' }[k] || 'How will we know the work is finished?'),
    platform: k => ({ service: 'Which platforms/accounts will we work on, and will I get access?', app: 'Android, iOS, or both?', web: 'Do you already have a domain and hosting, or should I arrange them?', content: 'Where will this be published?', video: 'Which platform is it for (YouTube, Instagram Reels, etc.)?' }[k] || 'Where will it run or be published?'),
    ownership: () => 'Should full rights and source files transfer to you after the final payment?',
  };
  function unclearQ(it) {
    const q = it.quote;
    switch (it.cat) {
      case 'urgency': return `You mentioned "${q}" — what exact date do you need it by?`;
      case 'flexible': return `You said "${q}" — is there still a target date I should plan around?`;
      case 'style': return `You said "${q}" — could you share 2–3 examples that feel "${q}" to you?`;
      case 'quality': return `You said "${q}" — what would make it "${q}" for you? Any example or measurable expectation?`;
      case 'simple': return `You said "${q}" — can you list exactly which pages/features you need?`;
      case 'quantity': return `You said "${q}" — how many exactly, or can you list them?`;
      case 'budget': return `You said "${q}" — what budget range do you have in mind?`;
      case 'revisions': return `You said "${q}" — can we agree on a fixed number of revision rounds?`;
      case 'likeref': return `You said "${q}" — which specific features or parts of ${it.ref} do you want?`;
      case 'reldate': return it.resolved ? (it.resolved.length > 1 ? `You said "${q}" — do you mean ${it.resolved.join(' or ')}?` : `You said "${q}" — just confirming, that's ${it.resolved[0]}, right?`) : `You said "${q}" — which exact date is that?`;
      case 'conflict': return `You mentioned ${[q].concat(it.others || []).map(x => '"' + x + '"').join(' and ')} — which one is correct?`;
      case 'datecheck': return `You mentioned "${q}" — is that the final deadline?`;
      case 'other': return `You said "${q}" — could you be more specific?`;
      case 'future': return `You mentioned "${q}" for later — should it be part of this project and quote, or a separate phase?`;
      case 'choice': return `You mentioned ${[q].concat(it.others || []).map(x => '"' + x + '"').join(' or ')} — which one should I go with?`;
      case 'uncertain': return it.slot === 'scope' && !/\d/.test(q) ? `You said "${q}" — which part are you unsure about? I can suggest options.` : `You sounded unsure about "${q}" — should I include it?`;
      case 'delegated': return `You left "${q}" to me — shall I send 2–3 options for you to pick from?`;
      case 'approxdate': return `You said "${q}" — what exact date should I plan the delivery for?`;
      default: return `Could you clarify "${q}"?`;
    }
  }

  const MISSING_HI = {
    deliverable: () => 'Exactly kya banana hai — website, app, logo ya kuch aur?',
    scope: k => ({ service: 'Kaun se channels, aur kitne time ke liye (jaise 3 mahine)? Kitne posts/campaigns?', web: 'Kitne pages chahiye, aur kaun-kaun se (Home, About, Services, Contact)?', app: 'Kaun-kaun si screens chahiye, roughly kitni?', design: 'Shuru mein kitne concepts/options dekhna chahenge?', content: 'Kitne pieces chahiye, aur har ek kitna lamba (word count)?', video: 'Kitne videos, aur har ek ki length kitni?' }[k] || 'Kaam kitna bada hai — kitne pages, screens ya items?'),
    features: k => k === 'app' ? 'App mein kya-kya hona chahiye — login, search, cart, payments, order tracking, notifications?' : 'Isme kya-kya features chahiye — contact form, booking, payments, login, admin panel?',
    content: () => 'Text, images aur logo kaun dega — aap ya main?',
    design: () => 'Koi style socha hai — brand colours, fonts, ya 2–3 reference examples jo aapko pasand hon?',
    responsibilities: () => 'Aapki side se final approval kaun dega?',
    deadline: () => 'Exact deadline kya hai? Beech mein koi milestone chahiye?',
    budget: () => 'Budget kitna socha hai, aur payment kaise karenge (advance + delivery pe)?',
    revisions: () => 'Kitne rounds of revisions include karein?',
    done: k => ({ service: 'Success kaise measure karenge — leads, traffic, followers ya sales? Koi target number?', web: 'Kaam "done" kab maanenge — aapke domain pe live hone pe, ya files handover pe?', app: 'Done kab maanenge — Play Store/App Store pe live hone pe, ya working build milne pe?', design: 'Final files kis format mein chahiye (PNG, SVG, PDF, source file)?', content: 'Final content kis form mein chahiye (Google Doc, website pe published, SEO-ready)?', video: 'Final format aur resolution kya chahiye?' }[k] || 'Kaam complete kab maana jayega?'),
    platform: k => ({ service: 'Kaun se platforms/accounts pe kaam hoga, aur access milega?', app: 'Android, iOS, ya dono?', web: 'Domain aur hosting already hai, ya main arrange karun?', content: 'Ye kahan publish hoga?', video: 'Kis platform ke liye hai (YouTube, Instagram Reels, etc.)?' }[k] || 'Ye kahan chalega ya publish hoga?'),
    ownership: () => 'Final payment ke baad saare rights aur source files aapke — theek hai?',
  };
  function unclearHi(it) {
    const q = it.quote, A = `Aapne "${q}" bola`;
    switch (it.cat) {
      case 'urgency': return `${A} — exact kis date tak chahiye?`;
      case 'flexible': return `${A} — phir bhi koi target date rakh lein?`;
      case 'style': return `${A} — 2–3 examples share kar sakte hain jo aapko "${q}" lagte hain?`;
      case 'quality': return `${A} — aapke liye "${q}" ka matlab kya hai? Koi example?`;
      case 'simple': return `${A} — exactly kaun se pages/features chahiye, list kar denge?`;
      case 'quantity': return `${A} — exactly kitne?`;
      case 'budget': return `${A} — budget range kitni hai?`;
      case 'revisions': return `${A} — fixed number of revision rounds decide kar lein?`;
      case 'likeref': return `${A} — ${it.ref} ke kaun se specific features chahiye?`;
      case 'reldate': return it.resolved ? (it.resolved.length > 1 ? `${A} — matlab ${it.resolved.join(' ya ')}?` : `${A} — matlab ${it.resolved[0]}, right?`) : `${A} — exact date kya hogi?`;
      case 'conflict': return `Aapne ${[q].concat(it.others || []).map(x => '"' + x + '"').join(' aur ')} dono bola — kaunsa sahi hai?`;
      case 'datecheck': return `Aapne "${q}" mention kiya — kya ye final deadline hai?`;
      case 'future': return `Aapne "${q}" baad ke liye bola — kya ye isi project aur quote mein hoga, ya alag phase mein?`;
      case 'choice': return `Aapne ${[q].concat(it.others || []).map(x => '"' + x + '"').join(' ya ')} bola — kaunsa final karein?`;
      case 'uncertain': return it.slot === 'scope' && !/\d/.test(q) ? `${A} — kis cheez ke baare mein sure nahi hain? Main options suggest kar sakta hoon.` : `"${q}" ke baare mein aap sure nahi lage — kya ise include karein?`;
      case 'delegated': return `"${q}" aapne mujh pe chhoda — kya main 2–3 options bhej doon, aap choose kar lena?`;
      case 'approxdate': return `${A} — delivery ke liye exact date kya rakhein?`;
      case 'other': return `${A} — thoda specific bata denge?`;
      default: return `"${q}" thoda clear kar denge?`;
    }
  }
  // Most decision-critical slots first, so the client answers what blocks the quote.
  const PRIORITY = ['deliverable', 'scope', 'features', 'deadline', 'budget', 'content', 'design', 'done', 'revisions', 'platform', 'responsibilities', 'ownership'];
  // At most `limit` questions (default 6), most decision-critical first:
  // conflicts and either/or choices, then unclear and missing items by how much they block the quote.
  const QUESTION_LIMIT = 6;
  function questions(result, state = {}, lang = 'en', limit = QUESTION_LIMIT) {
    const UQ = lang === 'hi' ? unclearHi : unclearQ, MQ = lang === 'hi' ? MISSING_HI : MISSING_Q;
    const rank = slot => PRIORITY.indexOf(slot);
    const cand = [];
    const unclear = result.items.filter(it => labelOf(it, state) === 'unclear').sort((a, b) => rank(a.slot) - rank(b.slot) || a.start - b.start);
    const seenChoice = new Set();
    for (const it of unclear) {
      if (it.cat === 'choice') { const key = [it.quote].concat(it.others || []).sort().join('|'); if (seenChoice.has(key)) continue; seenChoice.add(key); }
      const urgent = it.cat === 'conflict' || it.cat === 'choice';
      cand.push({ score: (urgent ? -100 : 0) + rank(it.slot) * 2 + (it.cat === 'future' ? 30 : 0), text: UQ(it), start: it.start });
    }
    // approximate / capped budget: confirmed, but the exact cap still matters for the quote
    for (const it of result.items) if (labelOf(it, state) === 'confirmed' && it.approx && it.slot === 'budget')
      cand.push({ score: rank('budget') * 2 + 1, start: it.start, text: lang === 'hi' ? `Aapne "${it.quote}" bola — kya ye maximum budget hai, aur payment kaise karenge (advance + delivery pe)?` : `You mentioned "${it.quote}" — is that your maximum, and how would you like to split payment (e.g. advance + on delivery)?` });
    const unclearSlots = new Set(unclear.map(it => it.slot));
    for (const m of result.missing) {
      if (state[m.id] === 'dismissed') continue;
      if (confirmedFor(result, m.slot, state).length) continue;
      if (unclearSlots.has(m.slot)) continue; // already asked via the unclear item
      cand.push({ score: rank(m.slot) * 2 + 1, start: Infinity, text: MQ[m.slot](result.kind) });
    }
    cand.sort((a, b) => a.score - b.score || a.start - b.start);
    return [...new Set(cand.map(c => c.text))].slice(0, limit);
  }
  function labelOf(it, state) { return state[it.id] || it.label; }
  function confirmedFor(result, slot, state) { return result.items.filter(it => it.slot === slot && labelOf(it, state) === 'confirmed'); }

  // ---------- brief (built ONLY from confirmed items) ----------
  function completeness(result, state = {}) {
    const appl = result.slots.filter(s => state['m-' + s.id] !== 'dismissed');
    const covered = new Set(result.items.filter(it => labelOf(it, state) === 'confirmed').map(it => it.slot));
    return appl.length ? Math.round(100 * appl.filter(s => covered.has(s.id)).length / appl.length) : 0;
  }
  function brief(result, state = {}) {
    const L = it => labelOf(it, state);
    const conf = result.items.filter(it => L(it) === 'confirmed');
    const d = conf.find(it => it.slot === 'deliverable');
    const lines = [`# Project Brief — ${d ? d.value : 'Untitled project'}`, ''];
    const meta = [];
    if (result.thread && result.thread.client) meta.push(`Client: ${result.thread.client}`);
    if (result.messageDate) meta.push(`Request date: ${result.messageDate}`);
    meta.push(`Job type: ${result.kind}`, `Completeness: ${completeness(result, state)}%`);
    lines.push(meta.join(' · '), '', '_Built only from what the client stated. Every line quotes the client’s own words; nothing was assumed._', '');
    lines.push('## Confirmed requirements', '');
    if (!conf.length) lines.push('_Nothing is confirmed yet — send the questions first._', '');
    for (const s of result.slots) {
      const its = conf.filter(it => it.slot === s.id); if (!its.length) continue;
      lines.push(`### ${s.name}`);
      const seenV = new Set();
      for (const it of its) { const v = it.value || it.quote; if (seenV.has(v.toLowerCase())) continue; seenV.add(v.toLowerCase());
        const tags = [state[it.id] === 'confirmed' && it.label !== 'confirmed' ? 'accepted by you' : '', it.relative ? 'relative date — confirm exact day' : '', it.approx ? 'approximate' : '', it.ai ? 'AI-suggested, verified' : ''].filter(Boolean);
        lines.push(`- ${v} — “${it.quote}”${tags.length ? ` _(${tags.join('; ')})_` : ''}`); }
      lines.push('');
    }
    const excl = result.items.filter(it => L(it) === 'excluded');
    if (excl.length) lines.push('## Out of scope — client said not needed', ...excl.map(it => `- ${SLOT_NAME[it.slot]}: ${it.value || it.quote} — “${it.quote}”`), '');
    const later = result.items.filter(it => L(it) === 'unclear' && it.cat === 'future');
    if (later.length) lines.push('## Later / optional — not in this quote unless confirmed', ...later.map(it => `- ${it.value || it.quote} — “${it.quote}”`), '');
    const open = [];
    for (const it of result.items) if (L(it) === 'unclear' && it.cat !== 'future') open.push(`- ${SLOT_NAME[it.slot]}: “${it.quote}” is unclear${it.note ? ` — ${it.note}` : ''}`);
    for (const m of result.missing) if (state[m.id] !== 'dismissed' && !confirmedFor(result, m.slot, state).length && !result.items.some(it => it.slot === m.slot && L(it) === 'unclear')) open.push(`- ${SLOT_NAME[m.slot]}: not stated`);
    if (open.length) lines.push('## Still open — not part of the agreed scope yet', ...open, '');
    return lines.join('\n');
  }


  // ---------- what is missing, and why it matters for THIS kind of job ----------
  // Plain, freelancer-facing reasons. No statistics or claims we cannot back up.
  const MISSING_WHY = {
    deliverable: () => 'Nothing says what to make, so nothing can be priced or planned yet.',
    scope: k => ({
      web: 'There is no page list, so you cannot price the site or say when an extra page is extra work.',
      app: 'There is no screen list, so you cannot estimate the build or tell when a new screen is extra work.',
      design: 'The number of concepts is not stated, so the client may expect more options than you priced.',
      content: 'The number of pieces and their length are not stated, so you cannot price the writing.',
      video: 'The number of videos and their length are not stated, so you cannot price the edit.',
      service: 'The channels and how long the work runs are not stated, so you cannot price a monthly fee.',
    }[k] || 'The size of the job is not stated, so you cannot price it.'),
    features: k => k === 'app'
      ? 'No app functions are confirmed. Login, payments or notifications each add build time, so the quote may miss work the client expects.'
      : 'No functions are confirmed. Forms, payments, logins or an admin panel each add build time, so the quote may miss work the client expects.',
    content: k => k === 'content'
      ? 'Source material, briefs or keywords are not mentioned, so you may have to research everything yourself.'
      : k === 'design' ? 'It is not stated who supplies the text, photos or brand files that go into the design, so the work can stall waiting for them.'
      : 'It is not stated who supplies the text, photos and logo. If you wait for them, the work stalls; if you make them, that is unpaid work.',
    design: () => 'There are no colours, fonts or reference examples, so the first draft is a guess and may be redone.',
    responsibilities: () => 'No one is named to review and approve, so feedback can be slow or come from several people who disagree.',
    deadline: () => 'There is no date, so you cannot plan the work or tell whether it needs rush pricing.',
    budget: () => 'There is no budget or payment plan, so you may quote above what the client can pay, or below what the work costs.',
    revisions: () => 'There is no limit on revisions, so changes can continue without end and without extra pay.',
    done: k => ({
      web: 'It is not agreed when the job is finished (live on their domain, or files handed over), so the final payment has no clear trigger.',
      app: 'It is not agreed whether the job ends at a store release or a working build, so the final payment has no clear trigger.',
      design: 'The final file formats are not stated, so handover can turn into extra export work.',
      content: 'The delivery form is not stated (document, published, SEO-ready), so the finish line is open.',
      video: 'The final format and resolution are not stated, so you may have to export again.',
      service: 'There is no target (leads, traffic, sales), so no one can say whether the work succeeded.',
    }[k] || 'It is not agreed when the job counts as finished, so the final payment has no clear trigger.'),
    platform: k => ({
      web: 'It is not stated who arranges and pays for the domain and hosting.',
      app: 'Android, iOS or both is not stated, and that changes the build and testing work.',
      service: 'The accounts you will work in, and whether you get access, are not stated.',
      content: 'Where it will be published is not stated, which decides the format and any SEO work.',
      video: 'The platform is not stated, and each platform needs a different size and length.',
    }[k] || 'Where it will run or be published is not stated.'),
    ownership: () => 'It is not stated whether source files and rights pass to the client after payment, so handover terms are open.',
  };
  const MISSING_AFFECTS = { deliverable: 'price', scope: 'price', features: 'price', budget: 'price', deadline: 'timeline', content: 'timeline', responsibilities: 'timeline', design: 'rework', revisions: 'rework', done: 'handover', ownership: 'handover', platform: 'setup' };
  const MISSING_PRIORITY = { deliverable: 'high', scope: 'high', features: 'high', deadline: 'high', budget: 'high', content: 'medium', design: 'medium', done: 'medium', platform: 'medium', revisions: 'low', responsibilities: 'low', ownership: 'low' };

  // One entry per slot that has no confirmed item. status "vague": the client touched it, but only with unclear words.
  function explainMissing(result, state = {}) {
    const P = { high: 0, medium: 1, low: 2 };
    const rank = slot => P[MISSING_PRIORITY[slot]] * 100 + PRIORITY.indexOf(slot);
    const out = [];
    for (const m of result.missing.slice().sort((a, b) => rank(a.slot) - rank(b.slot))) {
      if (state[m.id] === 'dismissed' || confirmedFor(result, m.slot, state).length) continue;
      const vague = result.items.filter(it => it.slot === m.slot && labelOf(it, state) === 'unclear').sort((a, b) => a.start - b.start);
      const why = MISSING_WHY[m.slot](result.kind);
      const ev = vague[0];
      out.push({
        slot: m.slot,
        name: SLOT_NAME[m.slot],
        status: ev ? 'vague' : 'not_mentioned',
        evidence: ev ? { quote: ev.quote, start: ev.start, end: ev.end } : null,
        why: ev ? `The client only said "${ev.quote}", which is not clear enough to act on. ${why}` : why,
        affects: MISSING_AFFECTS[m.slot],
        priority: MISSING_PRIORITY[m.slot],
        question: ev ? unclearQ(ev) : MISSING_Q[m.slot](result.kind),
        questionHi: ev ? unclearHi(ev) : MISSING_HI[m.slot](result.kind),
      });
    }
    return out;
  }

  // Replace a result's items with a reviewed list (e.g. after the AI review). Every quote is re-verified
  // against the text; anything that is not the client's exact words at its offsets is dropped.
  function withItems(result, items) {
    const T = result.text, keep = [];
    for (const it of items || []) {
      if (!it || !['confirmed', 'unclear', 'excluded', 'superseded', 'resolved'].includes(it.label)) continue;
      if (!SLOT_NAME[it.slot] || T.slice(it.start, it.end) !== it.quote) continue;
      keep.push({ ...it, verified: true });
    }
    keep.sort((a, b) => a.start - b.start);
    const r = { ...result, items: keep };
    r.missing = r.slots.filter(s => !keep.some(it => it.label === 'confirmed' && it.slot === s.id)).map(s => ({ id: 'm-' + s.id, label: 'missing', slot: s.id }));
    return r;
  }

  // ---------- client reply loop ----------
  // texts[0] is the original request, texts[1..] are the client's replies in order. Returns every version
  // of the analysis and, for the newest one, what changed compared with the version before it.
  const REPLY_SEP = '\n\n';
  function applyReply(texts, opts = {}) {
    const list = (Array.isArray(texts) ? texts : [texts]).map(t => String(t || '').replace(/\r\n?/g, '\n').trim()).filter(Boolean);
    if (!list.length) throw new Error('applyReply needs the original request text.');
    const versions = [];
    for (let v = 1; v <= list.length; v++) {
      const used = list.slice(0, v), parts = [];
      let text = used[0];
      for (const r of used.slice(1)) { parts.push(text.length + REPLY_SEP.length); text += REPLY_SEP + r; }
      const result = analyze(text, { ...opts, parts });
      versions.push({ version: v, text, parts, result, completeness: completeness(result) });
    }
    const latest = versions[versions.length - 1];
    return { versions, latest, changes: versions.length > 1 ? diffVersions(versions[versions.length - 2], latest) : null };
  }
  function diffVersions(prev, next) {
    const lastPart = next.parts[next.parts.length - 1];
    const fromReply = it => it.start >= lastPart;
    const live = it => it.label !== 'superseded' && it.label !== 'resolved';
    const show = it => ({ slot: it.slot, name: SLOT_NAME[it.slot], label: it.label, value: it.value || it.quote, quote: it.quote, start: it.start, end: it.end });
    const prevById = new Map(prev.result.items.map(it => [it.start + ':' + it.quote, it]));
    const replaced = [], resolved = [], added = [];
    for (const it of next.result.items) {
      const before = prevById.get(it.start + ':' + it.quote);
      if (before && before.label !== it.label && it.label === 'superseded') {
        const by = next.result.items.find(o => fromReply(o) && o.slot === it.slot && live(o) && it.note && it.note.includes(o.quote)) || next.result.items.find(o => fromReply(o) && o.slot === it.slot && live(o));
        replaced.push({ ...show(it), from: before.label === 'excluded' ? `Not needed: ${it.value || it.quote}` : it.value || it.quote, to: by ? (by.label === 'excluded' ? `Not needed: ${by.value || by.quote}` : by.value || by.quote) : null, byQuote: by ? by.quote : null });
      } else if (before && before.label === 'unclear' && it.label === 'resolved') {
        const by = next.result.items.find(o => fromReply(o) && o.slot === it.slot && live(o));
        resolved.push({ ...show(it), was: it.quote, now: by ? by.value || by.quote : null, byQuote: by ? by.quote : null });
      }
    }
    for (let k = resolved.length - 1; k >= 0; k--) if (replaced.some(r => r.slot === resolved[k].slot && r.byQuote === resolved[k].byQuote)) resolved.splice(k, 1);
    for (const it of next.result.items) if (fromReply(it) && live(it) && !replaced.some(r => r.byQuote === it.quote) && !resolved.some(r => r.byQuote === it.quote)) added.push(show(it));
    const prevMissing = new Set(prev.result.missing.map(m => m.slot));
    const nowMissing = new Set(next.result.missing.map(m => m.slot));
    return {
      fromVersion: prev.version, toVersion: next.version,
      completeness: { before: prev.completeness, after: next.completeness },
      added, replaced, resolved,
      filled: [...prevMissing].filter(s => !nowMissing.has(s)).map(s => SLOT_NAME[s]),
      stillMissing: [...nowMissing].map(s => SLOT_NAME[s]),
    };
  }

  const api = { analyze, withItems, applyReply, diffVersions, questions, explainMissing, brief, completeness, verify, confidence, mergeAI, clientView, SLOTS, SLOT_NAME, labelOf, VERSION: '4.3.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BriefReady = api;
})(this);
