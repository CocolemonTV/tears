// Turns letters into Blood: a main() that runs your function and answers every error it can fail with.
import { spawnSync } from 'node:child_process';
import { find, written } from './tears.js';
const oops = (msg, line = 1, why = '') => Object.assign(new Error(msg), { line, why, ours: true });

/** Asks the Blood compiler about a name. Gives back { name, text }. */
export const asker = cwd => (name, ...flags) => {
  const r = spawnSync('blood', ['--json', 'show', name, ...flags], { cwd, encoding: 'utf8' });
  if (r.error) throw oops("blood isn't here", 1, 'install it from https://blood-lang.org, then try again');
  let j; try { j = JSON.parse(r.stdout.split('\n')[0]); } catch {}
  if (j?.ok) return j;
  const c = spawnSync('blood', ['check', '--color=never'], { cwd, encoding: 'utf8' }), said = (c.stdout + c.stderr).trim();
  throw oops(`blood won't talk about \`${name}\``, 0, c.status ? said.split('\n').slice(0, 14).join('\n') : j?.message ?? `there is no ${name} here`); // line 0: not the letter's fault
};

/** Splits on commas and line ends that aren't inside brackets. */
export function split(s) { const out = ['']; let deep = 0; for (const c of s) { if ('{(<['.includes(c)) deep++; if ('})>]'.includes(c)) deep--; if (!deep && (c === ',' || c === '\n')) out.push(''); else out[out.length - 1] += c; } return out.map(x => x.trim()).filter(Boolean); }
const fieldsOf = s => Object.fromEntries(split(s).map(f => /^(?:(?:pub|priv)\s+)?(\w+)\s*:\s*([\w.]+)/.exec(f)).filter(Boolean).map(m => [m[1], m[2]]));

export function shape({ name, text }) {
  const m = /\b(struct|enum)\s+[\w.]+[^{]*\{([^]*)\}\s*$/.exec(text.replace(/\/\/[^\n]*/g, '').replace(/@\w+(\([^)]*\))?/g, ''));
  if (m?.[1] !== 'enum') return { name, fields: m ? fieldsOf(m[2]) : {} };
  return { name, variants: Object.fromEntries(split(m[2]).map(v => { const [, n, open, inside] = /^(\w+)\s*([{(]?)([^]*?)[})]?$/.exec(v); return [n, { fields: open === '{' ? fieldsOf(inside) : {}, rest: open === '{' ? ' { .. }' : open === '(' ? `(${split(inside).map(() => '_').join(', ')})` : '' }]; })) };
}

const quote = s => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n')}"`;

/** ask is asker(dir), or anything that answers the same way. Gives back { code, otherwise }. */
export function generate(letters, fn, ask, { to, file = 'letters.tears' } = {}) {
  const l = find(letters, to), space = fn.split('.').slice(0, -1).join('.');
  if (!space) throw oops(`which \`${fn}\``, 1, `say its whole name, like shop.${fn}`);
  if (/^main$/.test(fn.split('.').at(-1))) throw oops("blood won't let anybody call main", 1, `rename it to ${space}.open, give it: needs { std.sys.Host }, and I'll write main`);
  const sig = ask(fn, '--sig').text;
  if (!/\(\s*\)/.test(sig)) throw oops(`\`${fn}\` wants to be told things`, 1, "main has nothing to give it. it can't take parameters");
  const fails = /\bfails\s*\{([^}]*)\}/.exec(sig); if (!fails) throw oops(`\`${fn}\` says it never fails`, 1, 'then there is nothing to write');
  const local = n => { if (n.includes('.')) return ask(n); try { return ask(`${space}.${n}`); } catch { return ask(n); } };
  const types = split(fails[1]).map(n => shape(local(n))), arms = [], done = new Set(), otherwise = [];

  function arm(b, t, v, pattern, fields) {
    const key = v ? `${t.name}.${v}` : t.name; if (done.has(key)) return; done.add(key);
    const says = [...l.opening.says, ...b.says], hugs = [...new Set([...l.opening.hugs, ...b.hugs])].filter(h => Object.hasOwn(fields, h));
    for (const s of says) for (const [, x] of s.said.matchAll(/\{(\w+)\}/g)) if (x !== 'error' && !Object.hasOwn(fields, x)) throw oops(`${key} doesn't carry {${x}}`, s.line, Object.keys(fields).length ? `it has: ${Object.keys(fields).join(', ')}` : 'it carries nothing');
    // The name goes last, so a second reader (tears read) can tell exactly which error it was.
    const tag = `(${key}${hugs.length ? ' ' + hugs.map(h => `${h}={${h}}`).join('; ') : ''})`;
    const body = quote(`${written(l, says.map(s => s.said.replaceAll('{error}', key)))}\n\n${tag}`).replace(/\{(\w+)\}/g, (all, x) => hugs.includes(x) ? `$\{${x}}` : all);
    arms.push(`            // ${file}:${b.line}\n            ${pattern(hugs)} => tell(${body})`);
    if (b === l.other) otherwise.push(key);
  }
  const open = (hugs, fields, first = '') => { const named = [first, ...hugs].filter(Boolean); return Object.keys(fields).length ? ` { ${[...named, '..'].join(', ')} }` : ''; };
  const whole = (b, t) => t.variants
    ? Object.entries(t.variants).forEach(([v, { fields, rest }]) => arm(b, t, v, hugs => `${t.name}.${v}${hugs.length ? open(hugs, fields) : rest}`, fields))
    : arm(b, t, '', hugs => `${t.name}${open(hugs, t.fields) || ' {}'}`, t.fields);

  for (const b of l.whens.filter(w => w.name)) {
    const t = types.find(t => b.name === t.name || b.name.startsWith(t.name + '.')), v = t && b.name.slice(t.name.length + 1);
    if (!t) throw oops(`\`${fn}\` can't fail with ${b.name}`, b.line, `it can fail with: ${types.map(t => t.name).join(', ')}`);
    if (!v) { whole(b, t); continue; }
    if (t.variants) { const it = t.variants[v]; if (!it) throw oops(`there is no ${b.name}`, b.line, `there is: ${Object.keys(t.variants).join(', ')}`); arm(b, t, v, hugs => `${t.name}.${v}${hugs.length ? open(hugs, it.fields) : it.rest}`, it.fields); continue; }
    // std.sys.IoError.NotFound: a struct with a field that says which kind it is.
    const kinds = Object.entries(t.fields).filter(([, ty]) => /^[A-Z]|\.[A-Z]/.test(ty)).map(([f, ty]) => { try { return [f, shape(local(ty))]; } catch { return [f, {}]; } }).filter(([, s]) => s.variants);
    const hit = kinds.find(([, s]) => s.variants[v]); if (!hit) throw oops(`there is no ${b.name}`, b.line, kinds.length ? `there is: ${kinds.flatMap(([, s]) => Object.keys(s.variants)).join(', ')}` : `${t.name} only comes in one kind`);
    const { [hit[0]]: _, ...fields } = t.fields; arm(b, t, v, hugs => `${t.name}${open(hugs, t.fields, `${hit[0]}: .${v}${hit[1].variants[v].rest}`)}`, fields);
  }
  for (const t of types) whole(l.other, t);

  return { otherwise, code: `// Code generated by tears from ${file}. DO NOT EDIT.
namespace ${space}.letters

/// Runs ${fn}. If it fails, ${l.to} gets a letter.
/// There is no catch-all: when ${fn} learns a new way to fail, this stops compiling until tears runs again.
pub fn main() -> u8 {
    provide { std.sys.Host } {
        try { ${/->\s*u8\b/.test(sig) ? `${fn}()?` : `${fn}()?; 0`} } catch {
${arms.join('\n')}
        }
    }
}

priv fn tell(letter: str) -> u8 needs { std.sys.Stdio } {
    std.sys.Stdio.eprintln(letter)
    1
}
` };
}

/** Everything your project says about itself: [{ name, kind, sig, doc }]. */
export function outline(cwd) {
  const r = spawnSync('blood', ['--json', 'map', '--docs', '--sig'], { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw oops("blood isn't here", 1, 'install it from https://blood-lang.org, then try again');
  let j; try { j = JSON.parse(r.stdout.split('\n')[0]); } catch { throw oops("blood wouldn't list what's in here", 0, r.stderr.trim().split('\n')[0]); }
  return j.sigs.filter(s => !s.file.startsWith('.blood/') && s.visibility === 'pub' && !['impl', 'test'].includes(s.kind) && !/\.letters\.\w+$/.test(s.name));
}
