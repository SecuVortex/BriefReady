const B = require('../engine.js');
const cases = [
  'Build a modern website quickly',
  "Need a logo for my bakery, clean and simple, by next Friday. I'll send the name.",
  'Make an app like Zomato for my city ASAP',
  `Hi! Hope you're good. We need a 5 page website for our dental clinic — Home, About, Services, Gallery and Contact pages. Should have online booking and a WhatsApp button. Budget is ₹25,000, 50% advance. Need it live by 20 January 2027. I'll send the photos and text. Colours should be blue and white. 2 rounds of revisions. Best regards`,
];
for (const c of cases) {
  const r = B.analyze(c, { messageDate: '2026-12-08' });
  console.log('\n=== ' + c.slice(0, 70) + ' | kind=' + r.kind + ' dropped=' + r.dropped);
  for (const it of r.items) console.log(' ', it.label.padEnd(9), it.slot.padEnd(16), JSON.stringify(it.quote), it.verified ? '✓' : '✗', it.note || '');
  console.log('  MISSING:', r.missing.map(m => m.slot).join(', '));
  console.log('  Q:', B.questions(r).join('\n     '));
  if (c.length > 100) console.log(B.brief(r));
}
