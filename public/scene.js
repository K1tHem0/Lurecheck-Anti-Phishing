// The sea. The title floats on it, and the hook sinks as the score goes up.
import { Grid, start, at, hash, pick, calm } from './ascii.js';
import { ART } from './art.js';

const COLORS = ['#0f5f6b', '#1c8a94', '#53c2c0', '#ff6a4d', '#e9fbf6', '#ffd84a', '#0a3d4a', '#8fb9b8'];
const DEEP = 0, TEAL = 1, SEA = 2, CORAL = 3, FOAM = 4, LIGHT = 5, DARK = 6, GRAY = 7;
const small = () => innerWidth < 640;

// Rolling water: a letter for the crests and nothing for most of the gaps.
function water(c, r, t) {
  const v = Math.sin(c * 0.11 + t * 0.9 + r * 0.7) + Math.sin(c * 0.053 - t * 0.6 + r * 1.9) + hash(c, r) * 0.9;
  return v > 1.75 ? '~' : v > 1.35 ? '-' : v > 1.15 ? '.' : ' ';
}

function title(canvas) {
  const art = small() ? ART.titleSmall : ART.title, width = document.documentElement.clientWidth;
  const cell = Math.min(small() ? 6 : 8, (width * 0.92) / art.cols);
  const cols = Math.ceil(width / cell), top = 3, line = top + Math.round(art.rows * 0.64), rows = top + art.rows + 7;
  const grid = new Grid(canvas, cols, rows, cols * cell), left = Math.floor((cols - art.cols) / 2);
  return { grid, draw(t) {
    grid.touch(5);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, wave = line + 0.9 * Math.sin(c * 0.09 + t * 1.1) + 0.5 * Math.sin(c * 0.23 - t * 0.8);
      const under = r > wave;
      // Under the surface, the letters sway.
      const sway = under ? Math.round(Math.sin(r * 1.3 + t * 1.8) * Math.min(2, (r - wave) * 0.45)) : 0;
      const a = at(art, c - left + sway, r - top), letter = a < 0 ? ' ' : art.chars[a];
      if (letter !== ' ') { grid.cell(i, letter, under ? (r - wave > 3 ? TEAL : SEA) : FOAM, t, CORAL, LIGHT); continue; }
      if (Math.abs(r - wave) < 0.5) grid.cell(i, pick('~~~^~-', hash(c, 0, Math.floor(t * 2))), hash(c) > 0.7 ? FOAM : SEA, t, FOAM, LIGHT);
      else if (under) grid.cell(i, water(c, r, t), r - wave > 5 ? DEEP : TEAL, t, SEA, FOAM);
      else grid.put(i, hash(c, r, 7) > 0.992 ? '.' : ' ', hash(c, r, Math.floor(t / 2)) > 0.5 ? GRAY : DEEP);
    }
  } };
}

const HOOK = ['   _   ', '  (_)  ', '   H   ', '   H   ', '   H   ', ',  H   ', '|\\ H   ', 'H  H   ', '\\\\_/   ', ' "=    '];
const FISH = [
  { row: 9, speed: 4, text: '><>', color: LIGHT }, { row: 14, speed: -5, text: "<o))><", color: SEA }, { row: 20, speed: 3.2, text: '><>', color: SEA },
  { row: 23, speed: -3.4, text: '<><', color: GRAY }, { row: 11, speed: 5.5, text: '><((o>', color: CORAL }, { row: 33, speed: 2.4, text: '><>', color: TEAL },
];

function sea(canvas) {
  const cols = Math.max(56, Math.min(84, Math.round(canvas.parentElement.clientWidth / 6))), rows = 46;
  const grid = new Grid(canvas, cols, rows, canvas.parentElement.clientWidth), surface = 5, angler = ART.angler;
  const tip = score => surface + 4 + score * 0.335; // crosses into each zone at 25 and 60
  const zones = [[surface + 1, 'SHALLOW'], [Math.round(tip(25)), 'GETTING DEEP'], [Math.round(tip(60)), 'DEEP WATER']];
  const hookAt = Math.round(cols * 0.3), cells = new Array(cols * rows);
  let score = 0, near = 0;
  const write = (text, c, r, color) => { for (let k = 0; k < text.length; k++) if (text[k] !== ' ' && c + k >= 0 && c + k < cols && r >= 0 && r < rows) cells[r * cols + c + k] = [text[k], color]; };
  return { grid, draw(t) {
    const target = Number(canvas.dataset.score) || 0;
    score += (target - score) * (calm ? 1 : 0.07);
    near += ((target >= 60 ? 1 : 0) - near) * (calm ? 1 : 0.05); // the angler comes out for likely scams
    grid.touch(4);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const wave = surface + 0.7 * Math.sin(c * 0.16 + t * 1.2), zone = r < zones[1][0] ? 0 : r < zones[2][0] ? 1 : 2;
      cells[r * cols + c] = Math.abs(r - wave) < 0.5 ? ['~', FOAM] : r < wave ? [' ', 0]
        : r === zones[1][0] || r === zones[2][0] ? [c % 3 ? '-' : ' ', TEAL]
        : [water(c, r, t * 0.7), zone === 0 ? TEAL : zone === 1 ? DEEP : DARK];
    }
    // Small fish keep out of the deep when something big is down there.
    for (const f of FISH) {
      if (near > 0.4 && f.row > 22) continue;
      const span = cols + 20, x = Math.floor((((f.row * 17 + t * f.speed) % span) + span) % span) - 10;
      write(f.text, x, f.row + Math.round(Math.sin(t + f.row) * 0.6), f.color);
    }
    // Low scores leave only a faint light in the dark.
    const left = Math.round(cols - Math.min(48, cols - hookAt - 6) * near), top = rows - angler.rows + Math.round(Math.sin(t * 0.9) * 0.8);
    if (near > 0.02) for (let r = 0; r < angler.rows; r++) for (let c = 0; c < angler.cols; c++) {
      const a = r * angler.cols + c, y = r + top, x = c + left;
      if (angler.chars[a] !== ' ' && x < cols && y < rows && y > 0) cells[y * cols + x] = [angler.chars[a], parseInt(angler.tint[a], 36)];
    }
    const lamp = near > 0.02 ? [left + 10, top + 4] : [cols - 9, rows - 8 + Math.round(Math.sin(t * 0.7))];
    const glow = (near > 0.02 ? 5 : 2) + Math.sin(t * 2.3) * 0.7;
    for (let r = -6; r <= 6; r++) for (let c = -9; c <= 9; c++) {
      const d = Math.hypot(c / 1.5, r), x = lamp[0] + c, y = lamp[1] + r, i = y * cols + x;
      if (d > glow || x < 0 || x >= cols || y >= rows) continue;
      if (d < 1.3) cells[i] = ['@', LIGHT]; else if (cells[i][0] === ' ' || cells[i][1] === DARK) cells[i] = [d < 3 ? '*' : hash(x, y) > 0.4 ? '.' : ' ', LIGHT];
    }
    for (const [r, name] of zones) write(` ${name} `, 1, r + 1, FOAM);
    // The float, the line, then the hook.
    const end = Math.round(tip(score)), drift = Math.round(Math.sin(t * 0.8) * 0.8);
    write('.-.', hookAt - 1, surface - 3, CORAL); write('(###)', hookAt - 2, surface - 2, CORAL); write('(___)', hookAt - 2, surface - 1, FOAM);
    for (let r = surface; r < end - HOOK.length + 1; r++) write('|', hookAt + (r > surface + 6 ? drift : 0), r, FOAM);
    HOOK.forEach((text, k) => { if (end - HOOK.length + 1 + k > surface) write(text, hookAt - 3 + drift, end - HOOK.length + 1 + k, target >= 60 ? CORAL : FOAM); });
    for (let k = 0; k < 6; k++) { const y = end - ((t * 5 + k * 6) % 34); if (y > surface + 1) write(k % 2 ? 'o' : '.', hookAt + 5 + Math.round(Math.sin(y * 0.6 + k) * 1.6), Math.round(y), SEA); }
    cells.forEach(([letter, color], i) => grid.cell(i, letter, color, t, FOAM, LIGHT));
  } };
}

start(COLORS, () => [title(document.getElementById('title')), sea(document.getElementById('sea'))]);
