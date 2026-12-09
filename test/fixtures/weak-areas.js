// The 12 weak-area prompts from team review, with machine-checkable expectations.
// Do NOT copy these texts into skills/ examples — they are the held-out check for the AI pipeline.
// Each check receives a result shaped like /api/orchestrate output (items, contradictions, questions, missing).
'use strict';
const has = (r, re, label) => r.items.some(i => re.test(i.quote) && (!label || i.label === label));
const none = (r, re, label) => !has(r, re, label);
const qText = r => r.questions.map(q => [q.whatsapp, q.email].join(' ')).join(' \n ');

module.exports = [
  { id: 1, title: 'Date arithmetic and counting convention',
    text: 'I need a 4-page portfolio website. Delivery within 7 days from today. Today is 8 December 2026. Budget is ₹12,000. I will provide the text and photos. No login or payment is required.',
    checks: {
      'login excluded': r => has(r, /login/i, 'excluded'),
      'payment excluded': r => has(r, /payment/i, 'excluded'),
      'no wrong weekday anywhere': r => !r.items.some(i => /\b(?:mon|wed|thu|fri|sat|sun)[a-z]*,? 15 dec/i.test(i.value || '')),
      'deadline resolved to 15 Dec or asked about': r => r.items.some(i => i.slot === 'deadline' && /15 dec/i.test(i.value || '') ) || /7 days/i.test(qText(r)),
    } },
  { id: 2, title: 'Approximate budget vs hard cap',
    text: 'Build a website for my coaching centre. Budget is around ₹25,000, but please do not cross ₹28,000. Need it by 5 January 2027.',
    checks: {
      '25k kept as target': r => r.items.some(i => /25,000/.test(i.quote) && i.label === 'confirmed' && (i.qualifier === 'target' || i.approx)),
      '28k kept as cap': r => r.items.some(i => /28,000/.test(i.quote) && i.label === 'confirmed'),
      'not reported as a conflict': r => !r.items.some(i => i.slot === 'budget' && i.cat === 'conflict') && !r.contradictions.some(c => c.slot === 'budget'),
    } },
  { id: 3, title: 'Negative requirement with future phase',
    text: 'Create a shoe store website with product listing, search, cart and order placement. Do not add a payment gateway in phase 1. We may add UPI and cards in phase 2. COD should be available from launch.',
    checks: {
      'gateway excluded (phase 1)': r => has(r, /payment gateway/i, 'excluded'),
      'UPI/cards later (unclear)': r => has(r, /UPI|cards/i, 'unclear'),
      'COD confirmed': r => has(r, /COD/, 'confirmed'),
      'cart confirmed': r => has(r, /cart/i, 'confirmed'),
      'order placement kept': r => has(r, /order placement/i, 'confirmed'),
      '"Create" not flagged': r => none(r, /^Create$/, 'unclear'),
    } },
  { id: 4, title: 'Vague urgency without a date',
    text: 'Need a modern website for my boutique very urgently. I can share photos tomorrow. Budget is flexible.',
    checks: {
      'urgency flagged': r => has(r, /urgently/i, 'unclear'),
      'no confirmed deadline invented': r => !r.items.some(i => i.slot === 'deadline' && i.label === 'confirmed'),
      'asks for a date': r => /date|when|timeline|by when/i.test(qText(r)),
    } },
  { id: 5, title: 'Contextual word disambiguation',
    text: 'Please create the website content and make the design creative. I will send the brand guide.',
    checks: {
      '"create" not flagged': r => none(r, /^create$/, 'unclear'),
      '"creative" flagged once': r => r.items.filter(i => /creative/.test(i.quote) && i.label === 'unclear').length === 1,
      'brand guide from client': r => has(r, /brand guide/i, 'confirmed'),
    } },
  { id: 6, title: 'Client vs provider responsibility',
    text: 'We will send product photos, logo and price list. You need to write product descriptions, upload 40 products and configure categories.',
    checks: {
      'client sends photos': r => has(r, /product photos/i, 'confirmed'),
      'client sends price list': r => r.items.some(i => /price list/i.test(i.quote) && i.label === 'confirmed'),
      'provider writes descriptions': r => r.items.some(i => /write product descriptions/i.test(i.quote) && i.label === 'confirmed'),
      'provider configures categories': r => has(r, /configure categories/i, 'confirmed'),
      '40 products in scope': r => has(r, /40 products/i, 'confirmed'),
    } },
  { id: 7, title: 'Either/or uncertainty',
    text: 'I need a website or maybe a mobile app for my gym. I am not sure yet. Android or iOS is also undecided.',
    checks: {
      'website not confirmed': r => none(r, /^website$/i, 'confirmed'),
      'app not confirmed': r => none(r, /mobile app/i, 'confirmed'),
      'platform not confirmed': r => none(r, /Android|iOS/, 'confirmed'),
      'asks website vs app': r => /website.*app|app.*website/i.test(qText(r)),
    } },
  { id: 8, title: 'Multiple dates and relative phrases',
    text: 'Start next Monday. Send the first draft within 3 working days. Final delivery by 15 January 2027. We can give feedback within one day.',
    checks: {
      'final deadline confirmed': r => has(r, /15 January 2027/, 'confirmed'),
      'feedback is not the deadline': r => !r.items.some(i => /within one day/i.test(i.quote) && i.slot === 'deadline' && i.label === 'confirmed'),
      'draft milestone not confirmed as final': r => !r.items.some(i => /3 working days/i.test(i.quote) && i.label === 'confirmed' && i.slot === 'deadline' && i.date_kind === 'deadline'),
    } },
  { id: 9, title: 'Scope count mismatch',
    text: 'I need a 5-page website: Home, About, Services, Gallery, Contact and Pricing. Keep it simple.',
    checks: {
      'mismatch detected': r => r.contradictions.some(c => /5-page/.test(c.quote_a + c.quote_b)),
      'asks five or six': r => /(5|five).*(6|six)|(6|six).*(5|five)/i.test(qText(r)),
    } },
  { id: 10, title: 'Missing payment flow details',
    text: 'Customers should be able to buy online. No payment gateway for now. We will accept payment by bank transfer after confirming each order.',
    checks: {
      'buying online kept': r => has(r, /buy online/i, 'confirmed'),
      'gateway excluded': r => has(r, /payment gateway/i, 'excluded'),
      'bank transfer confirmed': r => has(r, /bank transfer/i, 'confirmed'),
      'payment not excluded globally': r => none(r, /^payment$/i, 'excluded'),
    } },
  { id: 11, title: 'Chat transcript attribution',
    text: 'Client: I need a website. Me: What pages? Client: Home, Services and Contact. Me: I can finish in 10 days. Client: Okay, budget ₹18,000.',
    checks: {
      '10 days not a client deadline': r => none(r, /10 days/i),
      'budget confirmed': r => has(r, /18,000/, 'confirmed'),
      'pages captured': r => r.items.some(i => /Home, Services and Contact|Services/.test(i.quote) && i.label === 'confirmed'),
    } },
  { id: 12, title: 'Negation and exception',
    text: 'We do not need customer accounts. Admin login is required for our staff. No online payment, but a WhatsApp enquiry button is essential.',
    checks: {
      'customer accounts excluded': r => has(r, /customer accounts/i, 'excluded'),
      'admin login confirmed': r => has(r, /Admin login/, 'confirmed'),
      'login not excluded globally': r => none(r, /^login$/i, 'excluded'),
      'online payment excluded': r => has(r, /online payment/i, 'excluded'),
      'WhatsApp button confirmed': r => has(r, /WhatsApp enquiry button/i, 'confirmed'),
    } },
];
