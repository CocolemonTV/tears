// Tears: says what people read when your program breaks. Every file is letters.
const oops = (msg, line = 1, why = '') => Object.assign(new Error(msg), { line, why, ours: true });
const NAME = '[A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)+', HOLE = /\{(\w+)\}/g;
const plain = s => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");

// ---- reading the letters
/** A quoted pattern: {name} catches whatever is there. A dotted name: an error Blood knows. */
function matcher({ text, name }) {
  if (name) return { fields: null, re: new RegExp(`(?<![\\w.])${name.replaceAll('.', '\\.')}(?:\\.\\w+)*(?![\\w.])(?: ([^\\n]*)\\))?`) };
  const parts = text.split(HOLE), fields = [];
  return { fields, re: new RegExp(parts.map((p, i) => i % 2 ? (fields.push(p), i === parts.length - 2 && !parts[i + 1] ? '([^\\n]+)' : '([^\\n]+?)') : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join(''), 'i') };
}

export function parse(src) {
  const letters = []; let to, part, signed = 0; // signed: 0 writing, 1 in the signature, 2 done
  src.replace(/\r/g, '').split('\n').forEach((raw, i) => {
    const said = raw.trim(), t = plain(said), line = i + 1; let m;
    const branch = more => ({ line, hugs: [], says: [], ...more });
    if (!t) { if (signed === 1 && to.from.length) signed = 2; return; }
    if (t.startsWith('--')) return;
    if (m = /^dear (.+),$/i.exec(t)) { part = branch(); to = { to: m[1], line, sorry: false, opening: part, whens: [], other: null, from: [], ps: [] }; letters.push(to); signed = 0; return; }
    if (!to) throw oops(`letters start with Dear, not \`${said}\``, line, 'try: Dear customer,');
    if (/^p\.s\./i.test(t)) {
      if (!(m = new RegExp(`^p\\.s\\.\\s+(?:"(.*?)"|(${NAME}(?: [^"]*)?))\\s+gets\\s+"(.*)"$`, 'i').exec(t))) throw oops('that P.S. trails off', line, 'say: P.S. "the error" gets "a few words from the letter"');
      to.ps.push({ line, error: m[1] ?? `(${m[2]})`, gets: m[3] }); return;
    }
    if (/^love,$/i.test(t)) { if (signed) throw oops('you already signed this letter', line); signed = 1; return; }
    if (signed === 1) { to.from.push(said); return; }
    if (signed === 2) throw oops(`you already said goodbye, and then you said \`${said}\``, line, 'start another letter with Dear');
    if (/^i'm sorry\.?$/i.test(t)) { to.sorry = true; return; }
    if (m = new RegExp(`^when\\s+(?:"(.+)"|(${NAME}))$`, 'i').exec(t)) { part = branch({ text: m[1], name: m[2] }); Object.assign(part, matcher(part)); to.whens.push(part); return; }
    if (/^when\s+(\S+|".*)$/i.test(t)) throw oops(`when what? \`${said}\``, line, 'put the error in quotes, or use its whole name, like shop.Closed.NoLemons');
    if (/^otherwise$/i.test(t)) { if (to.other) throw oops('there are two otherwises', line); part = to.other = branch({ fields: [] }); return; }
    if (m = /^hug (\w+(?:(?:\s*,\s*|\s+and\s+)\w+)*)$/i.exec(t)) { part.hugs.push(...m[1].split(/\s*,\s*|\s+and\s+/)); return; }
    part.says.push({ said, line });
  });
  check(letters); return letters;
}

function check(letters) {
  if (!letters.length) throw oops('there is nobody to write to', 1, 'start with: Dear customer,');
  const names = new Set();
  for (const l of letters) {
    const key = l.to.toLowerCase(); if (names.has(key)) throw oops(`you wrote to ${l.to} twice`, l.line); names.add(key);
    if (!l.sorry) throw oops(`the letter to ${l.to} never says sorry`, l.line, "add: I'm sorry.");
    if (!l.other) throw oops(`some errors would get no letter from you, ${l.to} would just see nothing`, l.line, 'add an otherwise');
    if (!l.from.length) throw oops(`the letter to ${l.to} isn't signed`, l.line, 'end it with Love, and who it is from');
    const before = [];
    for (const b of [l.opening, ...l.whens, l.other]) {
      const hugs = [...l.opening.hugs, ...b.hugs], fields = b.fields === null ? null : [...b.fields ?? [], 'error'];
      for (const { said, line } of b.says) for (const [, x] of said.matchAll(HOLE)) {
        if (fields && !fields.includes(x)) throw oops(`nobody knows what {${x}} is`, line, fields.length > 1 ? `this one has: ${fields.map(f => `{${f}}`).join(', ')}` : 'you can use {error}, or catch something in the when: "can\'t open {file}"');
        if (!hugs.includes(x)) throw oops(`{${x}} comes straight out of the error. it could be a password`, line, `if ${l.to} is allowed to read it: hug ${x}`);
      }
      if (b === l.opening) continue;
      if (!b.says.length) throw oops('you started this one and then said nothing', b.line);
      if (!b.says.some(s => /^you (can|don't have to|don't need to)\b/i.test(plain(s.said)))) throw oops(`you told ${l.to} it broke. you didn't say what to do`, b.line, 'add a line that starts with: You can');
      const same = b.name ? before.find(o => o.name && (b.name === o.name || b.name.startsWith(o.name + '.'))) : before.find(o => o.text === b.text && b !== l.other);
      if (same) throw oops('you already answered this one', b.line, `line ${same.line} gets there first`);
      before.push(b);
    }
  }
}

// ---- hiding what shouldn't be seen
const SECRETS = [
  [/(\w+:\/\/[^\s:/@]*:)[^\s@]+@/g, '$1~~~~@'],
  [/\b((?:api[_-]?key|access[_-]?key|token|secret|password|passwd|pwd|authorization)["']?\s*[=:]\s*["']?)(?:(?:bearer|basic)\s+)?[^\s"',;]+/gi, '$1~~~~'],
  [/\b(bearer\s+)[\w.~+/=-]{8,}/gi, '$1~~~~'],
  [/\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs]|AKIA|AIza)[\w-]{10,}/g, '~~~~'], [/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?/g, '~~~~'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '~~~~'], [/((?:\/Users\/|\/home\/|\\Users\\))[^/\\\s]+/g, '$1~~~~'], [/\b(?=\w*\d)(?=\w*[a-z])\w{32,}\b/gi, '~~~~'],
];
/** Tears runs the ink on anything that looks private: keys, passwords, emails, your name in a path. */
export const smudge = s => SECRETS.reduce((t, [re, to]) => t.replace(re, to), String(s));

// ---- writing
export const find = (letters, to) => to === undefined ? letters[0] : letters.find(l => l.to.toLowerCase() === to.toLowerCase()) ?? (() => { throw oops(`there is no letter to ${to}`, 1, `you wrote to: ${letters.map(l => l.to).join(', ')}`); })();

/** The letter somebody gets for this error. Gives back { to, says, from, text }. */
export function read(letters, error, { to } = {}) {
  const l = find(letters, to), text = String(error).replace(/\x1b\[[\d;]*m/g, '').slice(-20_000).trim(), got = { error: text }; let b = l.other;
  for (const w of l.whens) {
    const m = w.re.exec(text); if (!m) continue;
    if (w.fields) w.fields.forEach((f, i) => { got[f] = m[i + 1].trim(); }); else for (const [, k, v] of (m[1] ?? '').matchAll(/(\w+)=(.*?)(?:; (?=\w+=)|$)/g)) got[k] = v;
    b = w; break;
  }
  const says = [...l.opening.says, ...b.says].map(s => s.said.replace(HOLE, (_, x) => x in got ? smudge(got[x]) : "something it didn't say"));
  return { to: l.to, says, from: l.from, text: written(l, says) };
}
export const written = (l, says) => `Dear ${l.to},\n\nI'm sorry.\n${says.join('\n')}\n\nLove,\n${l.from.join('\n')}`;

export const safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
/** The same letter as a whole web page, for a 500 page. */
export const html = ({ to, says, from }) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>I'm sorry</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#e9eef6;color:#1f2f63;font:18px/32px "Courier Prime",Courier,monospace}main{box-sizing:border-box;width:min(560px,100%);padding:64px 40px;background:repeating-linear-gradient(#0000 0 31px,#27409b22 31px 32px),#fff;box-shadow:0 14px 34px -14px #1f2f6355}p{margin:0 0 32px;overflow-wrap:anywhere}p:last-child{margin:0}</style>
<main><p>Dear ${safe(to)},</p><p>I'm sorry. ${says.map(safe).join(' ')}</p><p>Love,<br>${from.map(safe).join('<br>')}</p></main></html>`;

/** Runs every P.S. */
export function test(letters) {
  const bad = []; let n = 0;
  for (const l of letters) for (const p of l.ps) { n++; const { says } = read(letters, p.error, { to: l.to }); if (!says.join(' ').includes(p.gets)) bad.push(`line ${p.line}: ${l.to} got "${says.join(' ')}"`); }
  return { ok: !bad.length, text: bad.length ? `${bad.length} of ${n} didn't. it didn't want to bother you, but you should know.\n${bad.join('\n')}` : `${n} passed. it's fine. it really is, this time.` };
}

export const report = (e, file) => `no, it's fine.\nit's just ${e.line ? `line ${e.line} of ${file}` : 'something in the blood'}.\n${e.message}.${e.why ? `\n${e.why}` : ''}`;
