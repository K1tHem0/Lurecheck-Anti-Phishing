# How it works

Read this with the code open. The aim is that you could explain every part in an interview.

## The files

| File | Job |
| --- | --- |
| `public/index.html`, `style.css` | The page and its look |
| `public/detector.js` | The rules and the score |
| `public/app.js` | Connects the page to everything else |
| `public/ai.js` | Asks the server for the AI opinion |
| `public/scene.js` | Moves the sea, the hook and the anglerfish |
| `public/ascii.js` | Draws grids of characters, quickly |
| `public/art.js` | The pictures, already turned into characters |
| `src/worker.js` | Runs on Cloudflare and passes AI requests to `functions/api/analyze.js` |
| `public/ai-shared.js` | Instructions for the AI, and checks on its answer |
| `functions/api/analyze.js` | Runs on Cloudflare and talks to the AI |
| `test/detector.test.js` | Checks that it all still works |

## What happens when you press Check

1. `app.js` reads the message and calls `checkMessage()` in `detector.js`.
2. Each rule in `RULES` searches the message and returns the positions it matched. No positions means the rule didn't fire.
3. `combine()` turns the weights into one score.
4. `app.js` uses the positions to highlight the text.

## The score

Adding weights up would go past 100. Instead, each sign removes part of the doubt that's left:

- Start with 100% doubt.
- A sign with weight 50 halves it, to 50%.
- Another 50 halves it again, to 25%.
- Score = 100 - 25 = **75**.

## Spotting a copied address

Web addresses are read from the right. `usps.com.package.example` belongs to `package.example`, not USPS. `belongsTo()` checks how the address **ends**, and `lookalike()` looks for a brand name in an address that brand doesn't own.

## Questions you might get asked

**Why not just use AI for everything?**
Rules give the same answer every time, cost nothing and keep the message private. AI is slower and can be tricked, so it only adds to the rules.

**What is prompt injection, and how do you handle it?**
It's when text the AI reads contains instructions meant to control it. The AI is told to treat the message as evidence, a rule flags the common phrases, and the AI's answer can't lower the score.

**Why use `textContent` and not `innerHTML`?**
The message comes from a stranger. `innerHTML` could run code hidden in it (cross-site scripting, or XSS). `textContent` only ever shows it as text.

**Why does the AI call go through a server function?**
The browser can't use Cloudflare's AI directly. The function also limits the message length and checks the AI's answer.

**How did you handle false alarms?**
Real companies write "never share your code", which looks a lot like a request for a code. `match()` skips a phrase that follows words like "never" or "don't". The tests include ordinary messages that must stay low.
