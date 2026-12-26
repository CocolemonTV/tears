// One page: what the code does, and what to do when it breaks.
import { find, safe } from './tears.js';

const words = s => safe(s).replace(/\[\[(.+?)\]\]|`(.+?)`/g, (_, a, b) => `<code>${a ?? b}</code>`), said = s => safe(s).replace(/\{(\w+)\}/g, '<i>$1</i>');
const id = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** code is outline(dir) from blood.js, or an empty list for anything that isn't Blood. */
export function docs(letters, code, { to, title }) {
  const l = find(letters, to), named = l.whens.filter(w => w.name), label = b => b.name ?? b.text ?? 'Anything else';
  /** The letters that answer one of the errors this function can fail with. */
  const breaks = c => (/\bfails\s*\{([^}]*)\}/.exec(c.sig)?.[1] ?? '').split(',').map(s => s.trim()).filter(Boolean).map(n => {
    const full = n.includes('.') ? n : `${c.name.split('.')[0]}.${n}`, hits = named.filter(w => w.name === full || w.name.startsWith(full + '.'));
    return hits.length ? hits.map(h => `<a href="#${id(h.name)}">${safe(h.name)}</a>`).join(', ') : `<a href="#anything-else">${safe(full)}</a>`; });
  const item = c => { const b = breaks(c); return `<article id="${id(c.name)}"><h3>${safe(c.name)}</h3>${c.doc ? `<p>${words(c.doc)}</p>` : '<p class="quiet">Nobody has explained this one yet.</p>'}<pre>${safe(c.sig)}</pre>${b.length ? `<p>Can go wrong with: ${b.join(', ')}</p>` : ''}</article>`; };
  const group = (h, kinds) => { const all = code.filter(c => kinds.includes(c.kind)); return all.length ? `<section><h2>${h}</h2>${all.map(item).join('')}</section>` : ''; };
  const known = ['fn', 'struct', 'enum', 'type', 'trait', 'service', 'layer', 'bundle'];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(title)}</title>
<style>
body{margin:0;background:#eef2f8;color:#1f2f63;font:17px/1.6 "Courier Prime",Courier,monospace}main{max-width:760px;margin:auto;padding:56px 22px 80px}
h1{font-size:44px;line-height:1.1;margin:0 0 8px}h2{font-size:26px;margin:56px 0 0}h3{font-size:18px;margin:0 0 6px;overflow-wrap:anywhere}p{margin:0 0 10px;max-width:62ch}
article{padding:22px 0;border-bottom:1px solid #27409b44;scroll-margin-top:16px}article:target{background:#fff;box-shadow:0 0 0 14px #fff}pre{background:#fff;padding:12px 16px;margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:15px}
a{color:#27409b}.quiet{color:#4b5a86}i{background:#27409b1c;padding:0 4px;font-style:normal}
</style></head><body><main>
<h1>${safe(title)}</h1>
<p><a href="#broken">Something broke</a></p>
${group('What it does', ['fn'])}${group('What it is made of', known.slice(1))}${group('The rest', [...new Set(code.map(c => c.kind))].filter(k => !known.includes(k)))}
<section id="broken"><h2>When it breaks</h2>${[...l.whens, l.other].map(b => `<article id="${id(label(b))}"><h3>${said(label(b))}</h3>${[...l.opening.says, ...b.says].map(s => `<p>${said(s.said)}</p>`).join('')}</article>`).join('')}</section>
</main></body></html>
`;
}
