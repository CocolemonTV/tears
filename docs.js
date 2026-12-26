// One page: what the code does, and what to do when it breaks.
import { find, safe } from './tears.js';

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const HREF = /^(?:https?:|mailto:|(?![^/?#]*:))/i; // a web page, an email, or somewhere in here. nothing else

/** The plain half of markdown: headings, lists, tables, quotes, code and links. Raw HTML comes out as text. link turns a name into its address, or nothing. */
export function markdown(src, link = () => '', at = '') {
  const code = t => { const to = link(t.replace(/\(\)$/, '')); return to ? `<a href="${safe(to)}"><code>${safe(t)}</code></a>` : `<code>${safe(t)}</code>`; };
  const line = s => s.split(/(`+[^`]+`+|\[\[[^\]]+\]\])/).map((t, i) => i % 2 ? code(t.replace(/^(`+|\[\[)\s?|\s?(`+|\]\])$/g, '')) : safe(t)
    .replace(/!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (all, text, to) => HREF.test(to) ? `<a href="${link(to) || to}">${text}</a>` : text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')).join('');
  const out = [], lines = src.replace(/\r/g, '').split('\n'); let para = [], list;
  const flush = () => { if (para.length) out.push(`<p>${line(para.join(' '))}</p>`); if (list) out.push(`<${list.tag}>${list.items.map(t => `<li>${line(t)}</li>`).join('')}</${list.tag}>`); para = []; list = null; };
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i], t = s.trim(); let m;
    if (m = /^(`{3,}|~{3,})/.exec(t)) { flush(); const body = []; while (++i < lines.length && !lines[i].trim().startsWith(m[1])) body.push(lines[i]); out.push(`<pre>${safe(body.join('\n'))}</pre>`); }
    else if (!t) flush();
    else if (m = /^(#{1,6})\s+(.*?)#*$/.exec(t)) { flush(); const n = Math.min(4, m[1].length + 1); out.push(`<h${n} id="${safe(at + slug(m[2]))}">${line(m[2])}</h${n}>`); }
    else if (t.startsWith('|')) { flush(); const rows = [t]; while (lines[i + 1]?.trim().startsWith('|')) rows.push(lines[++i].trim());
      out.push(`<div class="wide"><table>${rows.filter(r => !/^\|[\s:|-]+\|?$/.test(r)).map((r, k) => `<tr>${r.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => { const tag = k ? 'td' : 'th'; return `<${tag}>${line(c.trim().replace(/\\\|/g, '|'))}</${tag}>`; }).join('')}</tr>`).join('')}</table></div>`); }
    else if (m = /^(?:[-*+]|(\d+)[.)])\s+(.*)/.exec(t)) { const tag = m[1] ? 'ol' : 'ul'; if (para.length || list?.tag !== tag) { flush(); list = { tag, items: [] }; } list.items.push(m[2]); }
    else if (list && /^\s/.test(s)) list.items[list.items.length - 1] += ' ' + t;
    else { if (list) flush(); para.push(t.replace(/^>\s?/, '')); }
  }
  flush(); return out.join('\n');
}

const TYPES = ['struct', 'enum', 'type', 'refined', 'trait', 'service', 'layer', 'bundle'];
/** letters can be null. about is outline(dir) from blood.js, or { code: [] } for anything that isn't Blood. guides are markdown files: [{ file, text }]. */
export function docs(letters, about, { to, title, guides = [] }) {
  const l = letters && find(letters, to), code = about.code, names = new Set(code.map(c => c.name)), answers = l ? [...l.whens, l.other] : [];
  const label = b => b.name ?? b.text ?? 'Anything else', broken = b => `broken-${slug(label(b))}`, holes = s => safe(s).replace(/\{(\w+)\}/g, '<i>$1</i>');
  /** Looks a name up the way Blood would, from the inside out. */
  const known = (n, from) => { const up = from.split('.'); for (let k = up.length; k >= 0; k--) { const full = [...up.slice(0, k), n].join('.'); if (names.has(full)) return full; } };
  const page = f => guides.find(g => g.file === f || g.file === f.replace(/^\.?\//, '') || g.file === `guides/${f}`), linker = from => n => { const [f, h] = n.split('#'), g = f && page(f); if (g) return `#${slug(g.file)}${h ? '-' + h : ''}`; const full = known(n, from); return full ? `#${full}` : ''; };
  const typed = (text, from) => safe(text).replace(/(?<![\w.;&#])[A-Za-z_][\w.]*\b(?!:)/g, n => { const full = known(n, from); return full && full !== from ? `<a href="#${full}">${n}</a>` : n; });
  /** The letters that answer what this function can fail with. */
  const breaks = c => (/\bfails\s*\{([^}]*)\}/.exec(c.sig)?.[1] ?? '').split(',').map(s => s.trim()).filter(Boolean).flatMap(n => {
    const full = known(n, c.name) ?? n, hits = answers.filter(w => w.name && (w.name === full || w.name.startsWith(full + '.')));
    return hits.length ? hits.map(h => `<a href="#${broken(h)}">${safe(h.name)}</a>`) : l ? `<a href="#${broken(l.other)}">${safe(full)}</a>` : names.has(full) ? `<a href="#${full}">${safe(full)}</a>` : safe(full); });
  const owner = c => { const up = c.name.split('.').slice(0, -1).join('.'); return up !== c.name && types.some(t => t.name === up) ? up : ''; }, types = code.filter(c => TYPES.includes(c.kind));
  const item = (c, h = 'h3') => { const b = breaks(c); return `<article id="${c.name}"><${h}>${safe(c.name)}</${h}><pre>${typed(c.text ?? c.sig, c.name)}</pre>${c.doc ? markdown(c.doc, linker(c.name), `${c.name}-`) : '<p class="quiet">Nobody has explained this one yet.</p>'}${b.length ? `<p>Can go wrong with: ${b.join(', ')}</p>` : ''}</article>`; };

  const all = code.map(c => c.name.split('.')[0]), same = all.length && all.every(n => n === all[0]) ? all[0].length + 1 : 0, first = s => s?.split('\n')[0] ?? '';
  const row = (id, text, more = '') => `<li><a href="#${id}" data-s="${safe(`${text} ${more}`.toLowerCase())}">${safe(text)}</a></li>`, short = c => row(c.name, c.name.slice(same), first(c.doc));
  const nav = [], body = [], add = (h, id, links, html) => { nav.push(`<li><a href="#${id}">${h}</a><ul>${links}</ul></li>`); body.push(`<section id="${id}"><h2>${h}</h2>${html}</section>`); };
  for (const g of guides) {
    const at = slug(g.file), head = /^\s*#\s+(.+)\n?/.exec(g.text), h = g.file === 'README.md' ? 'Read me' : head?.[1] ?? g.file.replace(/^guides\/|\.md$/g, ''), text = head ? g.text.slice(head[0].length) : g.text;
    nav.push(`<li><a href="#${at}" data-s="${safe(g.text.toLowerCase().replace(/\s+/g, ' ').slice(0, 20_000))}">${safe(h)}</a></li>`); body.push(`<section id="${at}">${g.file === 'README.md' ? '' : `<h2>${safe(h)}</h2>`}${markdown(text, linker(all[0] ?? ''), `${at}-`)}</section>`);
  }
  const loose = code.filter(c => !TYPES.includes(c.kind) && !owner(c)), fns = loose.filter(c => c.kind === 'fn'), rest = loose.filter(c => c.kind !== 'fn'), of = t => code.filter(c => !TYPES.includes(c.kind) && owner(c) === t.name);
  if (fns.length) add('What it does', 'functions', fns.map(short).join(''), fns.map(c => item(c)).join(''));
  if (types.length) add('What it is made of', 'types', types.map(t => { const m = of(t); return m.length ? `<li><details><summary>${short(t).slice(4, -5)}</summary><ul>${m.map(c => row(c.name, c.name.slice(t.name.length + 1), `${t.name} ${first(c.doc)}`)).join('')}</ul></details></li>` : short(t); }).join(''), types.map(t => item(t) + of(t).map(c => item(c, 'h4')).join('')).join(''));
  if (rest.length) add('Everything else', 'else', rest.map(short).join(''), rest.map(c => item(c)).join(''));
  if (l) add('When it breaks', 'broken', answers.map(b => row(broken(b), label(b), b.says.map(s => s.said).join(' '))).join(''), answers.map(b => `<article id="${broken(b)}"><h3>${holes(label(b))}</h3>${[...l.opening.says, ...b.says].map(s => `<p>${holes(s.said)}</p>`).join('')}</article>`).join(''));

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(title)}</title>
<style>
:root{--bg:#e6ebf4;--paper:#fff;--ink:#1f2f63;--soft:#4b5a86;--link:#27409b;--line:#27409b33;--tint:#27409b12;--margin:#d4647a88}
@media(prefers-color-scheme:dark){:root{--bg:#0e1428;--paper:#151d38;--ink:#d9e1f7;--soft:#9aa8d0;--link:#a9bcff;--line:#a9bcff33;--tint:#a9bcff14;--margin:#d4647a66}}
*{box-sizing:border-box}html{scroll-padding-top:20px}body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.6 Charter,"Bitstream Charter",Cambria,Georgia,serif;display:grid;grid-template-columns:300px minmax(0,1fr)}
a{color:var(--link);text-underline-offset:3px}:focus-visible{outline:3px solid var(--link);outline-offset:2px}h1,h2,h3,h4,nav,pre,code,input{font-family:"Courier Prime",ui-monospace,Menlo,Consolas,monospace}
nav{position:sticky;top:0;height:100vh;overflow:auto;padding:28px 20px 40px 24px;font-size:15px;line-height:1.4}nav input{width:100%;min-height:44px;padding:0 12px;font-size:16px;border:2px solid var(--line);background:var(--paper);color:inherit}
nav ul{list-style:none;margin:0;padding:0}nav>ul>li{margin-top:22px}nav>ul>li>a{font-weight:700}nav a{display:inline-block;padding:4px 0;text-decoration:none;overflow-wrap:anywhere}nav a:hover{text-decoration:underline}nav li li li{padding-left:16px}summary{cursor:pointer}.none{color:var(--soft);margin-top:18px}[hidden]{display:none!important}
main{background:var(--paper);padding:56px clamp(20px,5vw,72px) 90px;border-left:2px solid var(--margin);min-height:100vh}main>*{max-width:820px}
h1{font-size:44px;line-height:1.1;margin:0 0 24px;overflow-wrap:anywhere}h1 small{font-size:18px;font-weight:400;color:var(--soft)}h2{font-size:28px;line-height:1.25;margin:0 0 18px}h3{font-size:20px;margin:34px 0 10px;overflow-wrap:anywhere}h4{font-size:17px;margin:28px 0 8px;overflow-wrap:anywhere}section{padding-top:52px}section:first-of-type{padding-top:0}
p,ul,ol{margin:0 0 14px;max-width:70ch}article{padding-bottom:18px;border-bottom:1px solid var(--line)}article:target{box-shadow:-14px 0 0 var(--paper),-18px 0 0 var(--link)}article h3,article h4{margin-top:24px}
pre{background:var(--tint);padding:12px 16px;margin:0 0 14px;font-size:15px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}pre a{text-decoration-color:var(--line)}code{font-size:.9em;background:var(--tint);padding:1px 4px;overflow-wrap:anywhere}article>p i,article h3 i{background:var(--tint);padding:0 4px;font-style:normal}.quiet{color:var(--soft)}
.wide{overflow-x:auto;margin-bottom:14px}table{border-collapse:collapse;font-size:16px}td,th{text-align:left;vertical-align:top;padding:7px 16px 7px 0;border-bottom:1px solid var(--line)}
@media(max-width:860px){body{display:block}nav{position:static;height:auto;max-height:46vh;padding:20px}main{padding-top:36px;border-left:0;border-top:2px solid var(--margin)}h1{font-size:36px}}
@media print{nav{display:none}body{display:block}}
</style></head><body>
<nav aria-label="Contents"><input type="search" placeholder="Search" aria-label="Search" autocomplete="off"><ul>${nav.join('')}</ul><p class="none" hidden>Nothing here says that.</p></nav>
<main><h1>${safe(title)}${about.version ? ` <small>${safe(about.version)}</small>` : ''}</h1>
${body.join('\n')}
</main>
<script>
const box = document.querySelector('nav input'), rows = [...document.querySelectorAll('nav [data-s]')], none = document.querySelector('.none');
box.addEventListener('input', () => {
  const q = box.value.trim().toLowerCase().split(/\\s+/).filter(Boolean), hits = rows.filter(a => q.every(w => a.dataset.s.includes(w)));
  for (const li of document.querySelectorAll('nav li')) li.hidden = q.length > 0 && !hits.some(a => li.contains(a));
  for (const d of document.querySelectorAll('nav details')) d.open = q.length > 0 && hits.some(a => d.contains(a)); none.hidden = hits.length > 0 || !q.length;
});
box.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const seen = rows.filter(a => a.getClientRects().length), q = box.value.trim().toLowerCase(), says = a => a.textContent.toLowerCase(); (seen.find(a => says(a) === q) ?? seen.find(a => says(a).includes(q)) ?? seen[0])?.click(); });
addEventListener('keydown', e => { if (e.key === '/' && !e.target.matches('input,textarea') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); box.focus(); } });
</script>
</body></html>
`;
}
