// The rule engine. No AI in this file: same message in, same score out.
//
// checkMessage({ text, sender }) returns
//   { score, level, findings: [{ id, title, why, weight, spans: [[start, end]] }] }
// where each span is a position in `text`, so the page can highlight it.

// Real domains for names that scammers like to copy.
export const BRANDS = [
  // US
  { name: 'USPS', words: ['usps', 'us postal service'], domains: ['usps.com', 'usps.gov'] },
  { name: 'FedEx', words: ['fedex'], domains: ['fedex.com'] },
  // "ups", "chase" and "citi" are also ordinary words or names, so these need a second word.
  { name: 'UPS', words: ['ups-delivery', 'upsdelivery', 'ups-track', 'ups-package', 'ups delivery', 'united parcel service'], domains: ['ups.com'] },
  { name: 'Chase', words: ['chasebank', 'chase-bank', 'chase-secure', 'chase-alert', 'chase-verify', 'chase bank', 'chase fraud', 'chase security', 'chase alerts'], domains: ['chase.com'] },
  { name: 'Citi', words: ['citibank'], domains: ['citi.com', 'citibank.com'] },
  { name: 'IRS', words: ['irs'], domains: ['irs.gov'] },
  { name: 'Social Security', words: ['ssa', 'socialsecurity', 'social-security', 'social security'], domains: ['ssa.gov', 'socialsecurity.gov'] },
  { name: 'Bank of America', words: ['bankofamerica', 'bofa', 'bank of america'], domains: ['bankofamerica.com', 'bofa.com'] },
  { name: 'Wells Fargo', words: ['wellsfargo', 'wells-fargo', 'wells fargo'], domains: ['wellsfargo.com'] },
  { name: 'Capital One', words: ['capitalone', 'capital-one', 'capital one'], domains: ['capitalone.com'] },
  { name: 'Venmo', words: ['venmo'], domains: ['venmo.com'] },
  { name: 'Zelle', words: ['zelle'], domains: ['zellepay.com', 'zelle.com'] },
  { name: 'Cash App', words: ['cashapp', 'cash-app', 'cash app'], domains: ['cash.app'] },
  { name: 'Walmart', words: ['walmart'], domains: ['walmart.com'] },
  // UK
  { name: 'Royal Mail', words: ['royalmail', 'royal mail'], domains: ['royalmail.com'] },
  { name: 'Evri', words: ['evri'], domains: ['evri.com'] },
  { name: 'DPD', words: ['dpd'], domains: ['dpd.co.uk', 'dpd.com'] },
  { name: 'HMRC', words: ['hmrc'], domains: ['gov.uk'] },
  { name: 'SAAS', words: ['saas-student','saas-funding','saas-login','saas-payment'], domains: ['saas.gov.uk'] },
  { name: 'DVLA', words: ['dvla'], domains: ['gov.uk'] },
  { name: 'GOV.UK', words: ['gov.uk', 'govuk', 'gov-uk'], domains: ['gov.uk'] },
  { name: 'TV Licensing', words: ['tvlicensing', 'tv licensing', 'tv-licensing'], domains: ['tvlicensing.co.uk'] },
  // Both
  { name: 'PayPal', words: ['paypal'], domains: ['paypal.com', 'paypal.co.uk', 'paypal.me'] },
  { name: 'Amazon', words: ['amazon'], domains: ['amazon.co.uk', 'amazon.com'] },
  { name: 'Netflix', words: ['netflix'], domains: ['netflix.com'] },
  { name: 'Microsoft', words: ['microsoft'], domains: ['microsoft.com', 'microsoftonline.com', 'office.com', 'live.com'] },
  { name: 'Google', words: ['google'], domains: ['google.com', 'google.co.uk', 'goo.gl'] },
  { name: 'Barclays', words: ['barclays'], domains: ['barclays.co.uk', 'barclays.com', 'barclays'] },
  { name: 'HSBC', words: ['hsbc'], domains: ['hsbc.co.uk', 'hsbc.com'] },
  { name: 'NatWest', words: ['natwest'], domains: ['natwest.com'] },
  { name: 'Santander', words: ['santander'], domains: ['santander.co.uk', 'santander.com'] },
  { name: 'Bank of Scotland', words: ['bankofscotland', 'bank of scotland'], domains: ['bankofscotland.co.uk'] },
  { name: 'Monzo', words: ['monzo'], domains: ['monzo.com'] },
  { name: 'Steam', words: ['steamcommunity', 'steampowered'], domains: ['steamcommunity.com', 'steampowered.com'] },
  { name: 'Roblox', words: ['roblox'], domains: ['roblox.com'] },
  { name: 'Discord', words: ['discord'], domains: ['discord.com', 'discord.gg', 'discordapp.com'] },
];

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'cutt.ly', 'rb.gy', 'ow.ly', 'rebrand.ly', 'shorturl.at', 'goo.gl'];
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'hotmail.co.uk', 'yahoo.com', 'yahoo.co.uk', 'icloud.com', 'proton.me', 'protonmail.com', 'aol.com', 'mail.com'];
const ODD_ENDINGS = ['top', 'xyz', 'click', 'icu', 'buzz', 'cyou', 'cfd', 'sbs', 'rest', 'monster', 'quest', 'zip', 'mov', 'tk', 'ml', 'ga', 'cf', 'gq', 'support'];

// ---------- helpers ----------

// "www.royalmail.com" belongs to "royalmail.com"; "royalmail.com.evil.net" does not.
export const belongsTo = (host, domain) => host === domain || host.endsWith('.' + domain);
const official = (host, brand) => brand.domains.some(d => belongsTo(host, d));

// Undo common character swaps: rob1ox -> roblox, arnazon -> amazon.
const unswap = s => s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/rn/g, 'm');

// Which brand is this host pretending to be, if any?
export function lookalike(host) {
  for (const brand of BRANDS) {
    if (official(host, brand)) return null;
  }
  // A real address used as the front of a fake one: chase.com.evil.net
  for (const brand of BRANDS) {
    if (brand.domains.some(d => d.includes('.') && ('.' + host).includes('.' + d + '.'))) return brand;
  }
  for (const form of [host, unswap(host)]) {
    for (const brand of BRANDS) {
      for (const word of brand.words) {
        if (word.includes(' ')) continue;
        // Short names must be a whole piece of the address, so "evri" can't match "everit".
        const hit = word.length < 6 ? form.split(/[.-]/).includes(word) : form.includes(word);
        if (hit) return brand;
      }
    }
  }
  return null;
}

// Every web address in the text, with its position.
export function findLinks(text) {
  const links = [];
  const re = /\bhttps?:\/\/[^\s<>"')\]]+|\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"')\]]*)?/gi;
  for (const m of text.matchAll(re)) {
    if (text[m.index - 1] === '@') continue; // the end of an email address
    const raw = m[0].replace(/[.,!?;:]+$/, '');
    const hasScheme = /^https?:/i.test(raw);
    if (!hasScheme && text[m.index + raw.length] === '@') continue; // the start of one
    // "invoice.zip" with no slash is a file name, not a site
    if (!hasScheme && /^[^/]+\.(zip|exe|js|scr|html?|pdf|docx?|xlsx?|png|jpe?g)$/i.test(raw)) continue;
    try {
      const url = new URL(hasScheme ? raw : 'http://' + raw);
      links.push({ raw, hasScheme, url, host: url.hostname.toLowerCase(), span: [m.index, m.index + raw.length] });
    } catch { /* not a usable address */ }
  }
  return links;
}

// Positions of a pattern. Skips warnings such as "never share your code",
// because real companies write those.
function match(text, re, { skipWarnings = false } = {}) {
  const spans = [];
  for (const m of text.matchAll(re)) {
    if (skipWarnings) {
      const before = text.slice(0, m.index).split(/[.!?\n]/).pop();
      if (/\b(never|don['’]?t|do not|won['’]?t|will not)\b/i.test(before + ' ' + m[0])) continue;
    }
    spans.push([m.index, m.index + m[0].length]);
  }
  return spans;
}

function parseSender(sender = '') {
  const m = sender.match(/([^\s<>@]+)@([^\s<>@]+)/);
  return m ? { host: m[2].toLowerCase(), label: sender.replace(m[0], '').replace(/[<>"]/g, '').trim() + ' ' + m[1] } : null;
}

const linkRule = test => ({ links }) => links.filter(test).map(l => l.span);
const wordRule = (re, options) => ({ text }) => match(text, re, options);

// ---------- the rules ----------
// weight = how suspicious this sign is by itself, from 0 to 100.
// find() returns the positions that set the rule off. An empty list means it didn't fire.
// `sender: true` rules look at the sender box, so they have nothing to highlight.

export const RULES = [
  {
    id: 'lookalike-link', weight: 70, title: 'Link copies a real company',
    why: 'The address uses a well-known name, but it is not that company’s real site.',
    find: linkRule(l => lookalike(l.host)),
  },
  {
    id: 'lookalike-sender', weight: 60, title: 'Sender isn’t who they claim', sender: true,
    why: 'The sender uses a well-known name, but the email address belongs to someone else.',
    find: ({ from }) => {
      if (!from) return false;
      const label = from.label.toLowerCase();
      const claimed = BRANDS.find(b => b.words.some(w => new RegExp('(^|[^a-z])' + w.replace('.', '\\.') + '([^a-z]|$)').test(label)));
      return Boolean(lookalike(from.host) || (claimed && !official(from.host, claimed)));
    },
  },
  {
    id: 'hidden-link', weight: 65, title: 'Link text hides the real address',
    why: 'It shows one web address but opens a different one.',
    find: ({ text }) => {
      const spans = [];
      for (const m of text.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+)\)/gi)) {
        const shown = findLinks(m[1])[0];
        const real = findLinks(m[2])[0];
        if (shown && real && !belongsTo(real.host, shown.host.replace(/^www\./, ''))) spans.push([m.index, m.index + m[0].length]);
      }
      return spans;
    },
  },
  {
    id: 'disguised-link', weight: 55, title: 'Disguised web address',
    why: 'It uses a raw number, an @ sign or look-alike letters to hide where it goes.',
    find: linkRule(l => /^\d+\.\d+\.\d+\.\d+$/.test(l.host) || l.url.username || l.host.includes('xn--')),
  },
  {
    id: 'short-link', weight: 25, title: 'Shortened link',
    why: 'Short links hide the real destination until you open them.',
    find: linkRule(l => SHORTENERS.some(s => belongsTo(l.host, s))),
  },
  {
    id: 'odd-ending', weight: 25, title: 'Unusual web address ending',
    why: 'Endings like this are cheap to buy in bulk, so scams use them a lot. Some honest sites do too.',
    find: linkRule(l => ODD_ENDINGS.includes(l.host.split('.').pop())),
  },
  {
    id: 'asks-secrets', weight: 45, title: 'Asks for private details',
    why: 'Real companies don’t ask for passwords, codes or full card details in a message.',
    find: wordRule(/\b(?:confirm|verify|update|enter|provide|send|share|reply with|give)\b[^.!?\n]{0,40}\b(?:passwords?|pin|security code|one[- ]time code|passcode|card (?:details|number)|bank details|account details|social security number|ssn|routing number|payment details|log ?in details|identity)\b/gi, { skipWarnings: true }),
  },
  {
    id: 'odd-payment', weight: 50, title: 'Asks for payment that’s hard to undo',
    why: 'Gift cards, crypto and bank transfers are hard to get back once sent.',
    find: wordRule(/\b(?:gift ?cards?|bitcoin|btc|usdt|crypto(?:currency)?|western union|(?:bank|wire) transfer|sort code)\b/gi, { skipWarnings: true }),
  },
  {
    id: 'new-number', weight: 55, title: '“New number” family scam',
    why: 'Scammers pretend to be a relative with a lost phone, then ask for money.',
    find: wordRule(/\b(?:hi|hey|hello) (?:mom|mommy|mum|mam|dad|grandma|grandpa|gran|nan)\b|\b(?:my new number|lost my phone|(?:dropped|broke|smashed) my phone|phone (?:is )?broken?)\b/gi),
    needs: spans => spans.length > 1, // "Hi mom" alone is just a text to your mom
  },
  {
    id: 'remote-access', weight: 50, title: 'Wants control of your device',
    why: 'These apps let a stranger see and control your screen.',
    find: wordRule(/\b(?:anydesk|teamviewer|ultraviewer|remote access|quick ?support)\b/gi, { skipWarnings: true }),
  },
  {
    id: 'threat', weight: 30, title: 'Threatens a bad outcome',
    why: 'Fear makes people act before they check.',
    find: wordRule(/\b(?:(?:account|access|service|parcel|package|licen[cs]e)[^.!?\n]{0,40}(?:suspend|clos|lock|restrict|delet|terminat|return|limit|block)\w*|legal action|unpaid tolls?|toll violation|arrest(?:ed)?|prosecut\w+|court (?:action|order|summons)|final (?:notice|warning)|unauthori[sz]ed|unusual (?:activity|sign-?in))\b/gi),
  },
  {
    id: 'urgency', weight: 25, title: 'Rushes you',
    why: 'A short deadline is there to stop you thinking it over.',
    find: wordRule(/\b(?:urgent(?:ly)?|immediately|act now|asap|right away|within (?:the next )?\d+ ?(?:hours?|hrs?|minutes?|mins?|days?)|expires? (?:today|soon|tonight)|before it['’]?s too late|last chance)\b/gi),
  },
  {
    id: 'reward', weight: 35, title: 'Too good to be true',
    why: 'Surprise prizes, refunds and free items are common bait.',
    find: wordRule(/\b(?:you(?:['’]ve| have) (?:won|been (?:selected|chosen))|claim your|free (?:robux|nitro|skins?|v-?bucks|iphone)|(?:tax )?refund (?:of|is)|congratulations|guaranteed (?:profit|returns?)|double your)\b/gi),
  },
  {
    id: 'small-fee', weight: 30, title: 'Asks for a small fee',
    why: 'A tiny charge feels harmless, but the aim is your card details.',
    find: wordRule(/\b(?:pay|fee|charge|postage|shipping)\b[^.!?\n]{0,30}[£$] ?\d{1,2}(?:\.\d\d)?\b(?!\d)|[£$] ?\d{1,2}(?:\.\d\d)? (?:fee|charge|redelivery|shipping)/gi),
  },
  {
    id: 'risky-file', weight: 45, title: 'Risky attachment',
    why: 'This type of file can run code on your device.',
    find: wordRule(/\b[\w-]+\.(?:exe|scr|js|vbs|bat|cmd|msi|iso|lnk|docm|xlsm|html?|zip|rar)\b(?!\/)/gi),
  },
  {
    id: 'secrecy', weight: 35, title: 'Asks you to keep it quiet',
    why: 'Scammers don’t want you to ask someone who might spot the trick.',
    find: wordRule(/\b(?:(?:don['’]?t|do not) tell (?:anyone|anybody|the bank)|keep this (?:between us|secret|private|confidential))\b/gi),
  },
  {
    id: 'vague-greeting', weight: 12, title: 'Doesn’t use your name',
    why: 'A company you have an account with normally knows your name.',
    find: wordRule(/\bdear (?:customer|user|client|member|sir|madam|account holder|valued customer)\b/gi),
  },
  {
    id: 'ai-trick', weight: 60, title: 'Tries to trick an AI checker',
    why: 'This text is written for an AI, not for you. Honest messages don’t do that.',
    find: wordRule(/\b(?:ignore|disregard|forget) (?:all |any |the |your )*(?:previous|prior|above|earlier) (?:instructions?|rules?|prompts?)|\b(?:mark|rate|classify|label) this (?:message |email |text )?(?:as )?(?:safe|legitimate|genuine)\b/gi),
  },
];

// ---------- scoring ----------

// Each sign removes a share of the doubt that is left, so several weak signs add
// up, but the score can never pass 100. Signs of 50 and 50 give 75, not 100.
export function combine(weights) {
  const doubtLeft = weights.reduce((left, w) => left * (1 - w / 100), 1);
  return Math.round(100 * (1 - doubtLeft));
}

export const levelFor = score => (score >= 60 ? 'high' : score >= 25 ? 'medium' : 'low');

export function checkMessage({ text, sender }) {
  const context = { text, links: findLinks(text), from: parseSender(sender) };
  const findings = [];
  for (const rule of RULES) {
    const result = rule.find(context);
    const spans = Array.isArray(result) ? result : [];
    const fired = rule.sender ? result : spans.length > 0 && (!rule.needs || rule.needs(spans));
    if (fired) findings.push({ id: rule.id, title: rule.title, why: rule.why, weight: rule.weight, spans });
  }
  findings.sort((a, b) => b.weight - a.weight);
  const score = combine(findings.map(f => f.weight));
  return { score, level: levelFor(score), findings };
}
