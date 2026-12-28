// Connects the page to the rule engine and the AI.
import { checkMessage, levelFor } from './detector.js';
import { finalScore } from './ai-shared.js';
import { askAI, AI_NOTE } from './ai.js';
import { EXAMPLES } from './examples.js';

const $ = id => document.getElementById(id);

// Messages come from strangers, so they only ever go in as plain text. Using
// innerHTML here could let a scam message run its own code on the page.
function el(tag, text, ...children) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  node.append(...children);
  return node;
}

const VERDICTS = {
  low: ['No obvious signs', 'The rules didn’t find much. If you weren’t expecting it, still check with the sender another way.'],
  medium: ['Be careful', 'Some things look off. Don’t use its links until you’ve checked with the sender another way.'],
  high: ['Looks like a scam', 'Don’t click, reply or pay. Contact the company yourself if you’re worried.'],
};

let current = null; // { text, sender, result }
let asking = 0;     // goes up each time, so a slow AI answer to an old message is ignored
let frame = 0;

// ---------- the gauge ----------

let depth = 0;
function sinkTo(target) {
  cancelAnimationFrame(frame);
  const from = depth;
  const start = performance.now();
  const draw = value => {
    depth = value;
    const y = 66 + value * 2.95; // the hook tip crosses into each zone at 25 and 60
    $('hook').setAttribute('transform', `translate(0 ${y})`);
    $('line').setAttribute('y2', y - 4);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(target);
  const step = now => {
    const t = Math.min(1, Math.max(0, (now - start) / 700));
    draw(from + (target - from) * (1 - (1 - t) ** 3));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

function showScore(score) {
  const [title, advice] = VERDICTS[levelFor(score)];
  $('score').textContent = score;
  $('verdict').textContent = title;
  $('advice').textContent = advice;
  sinkTo(score);
}

// ---------- the highlighted message ----------

function showMarked(text, findings) {
  // Cut the text wherever a highlight starts or ends, so overlaps work too.
  const cuts = new Set([0, text.length]);
  findings.forEach(f => f.spans.forEach(([a, b]) => cuts.add(a).add(b)));
  const points = [...cuts].sort((a, b) => a - b);
  const pieces = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const hits = findings.flatMap((f, n) => (f.spans.some(([s, e]) => s <= a && e >= b) ? [n] : []));
    if (!hits.length) { pieces.push(text.slice(a, b)); continue; }
    const mark = el('mark', text.slice(a, b));
    mark.dataset.hits = hits.join(' ');
    const ending = hits.filter(n => findings[n].spans.some(([, e]) => e === b));
    if (ending.length) mark.append(el('sup', ending.map(n => n + 1).join(', ')));
    pieces.push(mark);
  }
  $('copy').replaceChildren(...pieces);
}

function showFindings(findings) {
  $('found').textContent = findings.length === 0 ? 'No warning signs found' : `${findings.length} warning sign${findings.length === 1 ? '' : 's'}`;
  $('findings').replaceChildren(...findings.map((f, n) => {
    const strength = f.weight >= 45 ? 'Strong' : f.weight >= 25 ? 'Medium' : 'Weak';
    const item = el('li', '', el('i', String(n + 1)), el('h3', f.title), el('b', strength), el('p', f.why));
    // Point at a sign to light up the words that set it off.
    const light = on => document.querySelectorAll('mark').forEach(m => m.classList.toggle('on', on && m.dataset.hits.split(' ').includes(String(n))));
    item.addEventListener('pointerenter', () => light(true));
    item.addEventListener('pointerleave', () => light(false));
    return item;
  }));
}

// ---------- checking ----------

function remember() {
  try { sessionStorage.setItem('draft', JSON.stringify([$('sender').value, $('text').value])); } catch { /* storage is off */ }
}

function check() {
  const text = $('text').value.trim();
  const sender = $('sender').value.trim();
  if (!text) return $('text').focus();
  const result = checkMessage({ text, sender });
  current = { text, sender, result };
  asking++;
  $('from').textContent = 'From: ' + (sender || 'not given');
  showMarked(text, result.findings);
  showFindings(result.findings);
  showScore(result.score);
  $('answer').replaceChildren();
  $('ask').disabled = false;
  $('ask').textContent = 'Ask the AI';
  $('form').hidden = true;
  $('marked').hidden = false;
  remember();
}

const buttons = EXAMPLES.map(example => {
  const button = el('button', example.name);
  button.type = 'button';
  button.addEventListener('click', () => {
    $('sender').value = example.sender;
    $('text').value = example.text;
    check();
    press();
  });
  return button;
});
document.querySelector('.examples').append(...buttons);
const press = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', EXAMPLES[i].text === $('text').value));

$('form').addEventListener('submit', event => {
  event.preventDefault();
  check();
  press();
  if (current) $('copy').focus({ preventScroll: true });
});
$('form').addEventListener('input', remember);
$('edit').addEventListener('click', () => {
  $('marked').hidden = true;
  $('form').hidden = false;
  $('text').focus();
  $('text').select();
});

$('note').textContent = AI_NOTE;
$('ask').addEventListener('click', async () => {
  const id = ++asking;
  const { text, sender, result } = current;
  $('ask').disabled = true;
  $('ask').textContent = 'Reading it…';
  $('answer').replaceChildren();
  try {
    const ai = await askAI({ text, sender });
    if (id !== asking) return;
    const score = finalScore(result.score, ai.risk);
    const change = score > result.score
      ? `The AI put the risk at ${ai.risk}, so the score went from ${result.score} to ${score}.`
      : `The AI put the risk at ${ai.risk}. The score stays at ${score}, because the AI can only raise it.`;
    const clues = el('ul', '', ...ai.clues.map(c => el('li', '', el('q', c.quote), ' ' + c.why)));
    $('answer').replaceChildren(el('p', ai.summary), ...(ai.clues.length ? [clues] : []), el('p', change));
    showScore(score);
    $('ask').textContent = 'Asked';
  } catch (error) {
    if (id !== asking) return;
    $('answer').replaceChildren(el('p', error.message || 'The AI isn’t available right now.'));
    $('ask').disabled = false;
    $('ask').textContent = 'Try again';
  }
});

// Start with the last message from this tab, or the first example.
let draft = null;
try { draft = JSON.parse(sessionStorage.getItem('draft')); } catch { /* nothing saved */ }
[$('sender').value, $('text').value] = draft?.[1] ? draft : [EXAMPLES[0].sender, EXAMPLES[0].text];
check();
press();
