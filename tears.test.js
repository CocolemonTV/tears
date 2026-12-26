import { test as it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, read, html, test, smudge } from './tears.js';
import { generate, shape, starter } from './blood.js';
import { docs, markdown } from './docs.js';

const letter = (body, more = '') => `Dear customer,\nI'm sorry.\n${body}\notherwise\nSomething broke.\nYou can try again.\nLove,\nthe shop\n${more}`;
const wrong = (src, re) => assert.throws(() => parse(src), e => e.ours && e.line >= 1 && re.test(`${e.message} ${e.why}`), src);
const says = (src, error, o) => read(parse(src), error, o).says.join(' ');

it('the first letter that fits is the one they get', () => {
  const src = letter('when "ECONNREFUSED {where}"\nhug where\nThe kitchen at {where} isn’t answering.\nYou can wait.\nwhen "no such file or directory, open \'{file}\'"\nhug file\nI lost {file}.\nYou can find it.');
  assert.equal(says(src, 'Error: connect ECONNREFUSED 127.0.0.1:5432\n    at x'), 'The kitchen at 127.0.0.1:5432 isn’t answering. You can wait.');
  assert.equal(says(src, "\x1b[31mENOENT: no such  file\nor directory, open 'my lemons.txt'\x1b[0m"), 'I lost my lemons.txt. You can find it.');
  assert.equal(says(src, 'what'), 'Something broke. You can try again.');
  assert.equal(read(parse(src), 'what').text, "Dear customer,\n\nI'm sorry.\nSomething broke.\nYou can try again.\n\nLove,\nthe shop");
});
it('two people get two letters', () => {
  const src = letter('', letter('when "x"\nhug error\nIt said {error}\nYou can look.').replace('customer', 'owner'));
  assert.equal(says(src, 'x'), 'Something broke. You can try again.'); assert.equal(says(src, 'x', { to: 'Owner' }), 'It said x You can look.');
  assert.throws(() => says(src, 'x', { to: 'mum' }), /no letter to mum/);
});
it('manners are checked', () => {
  wrong('', /nobody to write to/); wrong('hello', /start with Dear/); wrong(letter('').replace("I'm sorry.", ''), /never says sorry/);
  wrong("Dear a,\nI'm sorry.\nLove,\nb", /otherwise/); wrong(letter('').replace('the shop', ''), /isn't signed/); wrong(letter('when "x"\nIt broke.'), /didn't say what to do/);
  wrong(letter('when "x"'), /said nothing/); wrong(letter('when "x"\nYou can a.\nwhen "x"\nYou can b.'), /already answered/); wrong(letter('when a.B\nYou can a.\nwhen a.B.C\nYou can b.'), /line 3 gets there first/);
  wrong(letter('when shop\nYou can a.'), /when what/); wrong(letter('', letter('')), /twice/); wrong(letter('', 'P.S. oops'), /trails off/); wrong(letter('', '\nand another thing'), /already said goodbye/);
});
it('nothing private gets out by accident', () => {
  wrong(letter('when "at {file}"\nLook in {file}.\nYou can cry.'), /could be a password.*hug file/); wrong(letter('when "x"\nSee {file}.\nYou can cry.'), /nobody knows what \{file\}/);
  for (const [s, hidden] of [['postgres://sam:hunter2@db/x', 'hunter2'], ['API_KEY=abc123', 'abc123'], ['password: "hunter2"', 'hunter2'], ['Authorization: Bearer abcdefghijk', 'abcdefghijk'], ['ghp_abcdefghijklmnop1234', 'ghp_abc'], ['mail sam@example.com', 'sam@'], ['/Users/sam/shop', 'sam'], ['C:\\Users\\sam\\shop', 'sam'], ['a94a8fe5ccb19ba61c4c0873d391e987982fbbd3', 'a94a8']]) assert.ok(!smudge(s).includes(hidden) && smudge(s).includes('~~~~'), smudge(s));
  for (const s of ['blood trap: division_by_zero in shop:shop.App.Shop at main.blood:23', '127.0.0.1:3210: Address already in use', "ENOENT: no such file, open 'lemons.txt'", 'shop.Closed.NoLemons']) assert.equal(smudge(s), s);
  const page = html(read(parse(letter('when "bad {x}"\nhug x\nIt was {x}.\nYou can cry.')), 'bad <script>alert(1)</script>')); assert.ok(!page.includes('<script>') && page.includes('&#60;script&#62;'));
});
it('a P.S. that fails really fails', () => {
  assert.deepEqual(test(parse(letter('when a.B.C\nhug d\nGot {d}.\nYou can a.', 'P.S. "x" gets "try again"\nP.S. a.B.C d=my file; e=2 gets "Got my file."'))), { ok: true, text: "2 passed. it's fine. it really is, this time." });
  const bad = test(parse(letter('', 'P.S. "x" gets "lemons"'))); assert.equal(bad.ok, false); assert.match(bad.text, /1 of 1 didn't[^]*bother you, but you should know/);
});

// ---- blood. These answers are copied from blood 0.0.24.
const TYPES = {
  'shop.open': 'pub fn open() needs { std.sys.Host } fails { std.sys.IoError, std.Malformed, Closed }', 'shop.calm': 'pub fn calm() needs { std.sys.Host }', 'shop.fussy': 'pub fn fussy(x: u8) fails { Closed }',
  'shop.Closed': 'namespace shop;\n@derive(Show) enum Closed { NoLemons, NoCups { needed: u64 }, Odd(u8, Map<str, u8>) }', 'std.Malformed': 'namespace std;\n/// at: {\n@derive(std.Eq, std.Show, Copy)\npub struct Malformed {\n    at: u64,\n}',
  'std.sys.IoError': 'namespace std;\n@derive(std.Eq)\npub struct std.sys.IoError {\n    kind: std.sys.IoKind,\n    path: str,\n}', 'std.sys.IoKind': 'namespace std;\npub enum std.sys.IoKind {\n    NotFound,\n    Other { code: i32 },\n}',
};
const ask = name => { if (!TYPES[name]) throw Object.assign(new Error(name), { ours: true }); return { name, text: TYPES[name] }; };
const make = (body, fn = 'shop.open') => generate(parse(letter(body)), fn, ask);

it('reads the shape of a blood type', () => {
  assert.deepEqual(Object.keys(shape(ask('shop.Closed')).variants), ['NoLemons', 'NoCups', 'Odd']); assert.equal(shape(ask('shop.Closed')).variants.Odd.rest, '(_, _)'); assert.deepEqual(shape(ask('std.Malformed')).fields, { at: 'u64' });
});
it('every way to fail gets its own arm, and there is no catch-all', () => {
  const { code, otherwise } = make('when std.sys.IoError.NotFound\nhug path\nNo {path}, "$5" gone.\nYou can look.\nwhen shop.Closed.NoCups\nhug needed\nWe need {needed}.\nYou can bring some.');
  assert.match(code, /std\.sys\.IoError \{ kind: \.NotFound, path, \.\. \} => tell\("[^\n]*No \$\{path\}, \\"\$\$5\\" gone\.[^\n]*\(std\.sys\.IoError\.NotFound path=\$\{path\}\)"\)/);
  assert.match(code, /shop\.Closed\.NoCups \{ needed, \.\. \} =>/); assert.match(code, /shop\.Closed\.Odd\(_, _\) =>/); assert.match(code, /std\.Malformed \{ \.\. \} =>/); assert.doesNotMatch(code, /^\s*_ =>/m);
  assert.deepEqual(otherwise, ['std.sys.IoError', 'std.Malformed', 'shop.Closed.NoLemons', 'shop.Closed.Odd']);
});
it('letters about errors that cannot happen are caught', () => {
  const no = (body, re, fn) => assert.throws(() => make(body, fn), e => e.ours && re.test(`${e.message} ${e.why}`));
  no('when shop.Closed.NoIce\nYou can a.', /no shop.Closed.NoIce.*NoLemons, NoCups/); no('when pg.Error\nYou can a.', /can't fail with pg.Error/); no('when std.sys.IoError.Lost\nYou can a.', /no std.sys.IoError.Lost.*NotFound/);
  no('when shop.Closed.NoLemons\nhug needed\n{needed}\nYou can a.', /NoLemons doesn't carry \{needed\}/); no('', /never fails/, 'shop.calm'); no('', /parameters/, 'shop.fussy'); no('', /call main/, 'shop.main');
});
it('new: a starter file that already passes its own checks and covers everything', () => {
  const src = starter('shop.open', ask), { otherwise } = generate(parse(src), 'shop.open', ask); assert.deepEqual(otherwise, []);
  assert.match(src, /when shop\.Closed\.NoLemons\n    No lemons\.\n    You can try again/); assert.match(src, /NoCups\n    -- it knows: needed\. to say one: hug needed, then \{needed\}/); assert.ok(src.indexOf('IoError.NotFound') < src.indexOf('when std.sys.IoError\n'));
});
it('markdown: the plain half, and nothing in it can run', () => {
  const link = n => n === 'Closed' ? '#shop.Closed' : '';
  assert.equal(markdown('one\ntwo **b** `a<b` [[Closed]] and `Closed`', link), '<p>one two <b>b</b> <code>a&#60;b</code> <a href="#shop.Closed"><code>Closed</code></a> and <a href="#shop.Closed"><code>Closed</code></a></p>');
  assert.equal(markdown('## Hi there\n- a\n  b\n- c\n\n1. d'), '<h3 id="hi-there">Hi there</h3>\n<ul><li>a b</li><li>c</li></ul>\n<ol><li>d</li></ol>'); assert.equal(markdown('```blood\n# no <b>\n```'), '<pre># no &#60;b&#62;</pre>');
  assert.match(markdown('| a | b |\n|---|:-:|\n| `x\\|y` | <i> |'), /<tr><th>a<\/th><th>b<\/th><\/tr><tr><td><code>x|y<\/code><\/td><td>&#60;i&#62;<\/td><\/tr>/);
  for (const bad of ['<script>x</script>', '[x](javascript:alert(1))', '[x](JaVaScript:alert(1))', '[x](data:text/html,x)', '[x]( javascript:x)', '[x](\x01javascript:x)', '![x](vbscript:x)', '[x](https://a"onclick=alert(1))', '`"><img onerror=x>`']) assert.doesNotMatch(markdown(bad), /<script|<img|href="(?!https)|"onclick/i, bad);
});
const CODE = [{ name: 'shop.Closed', kind: 'enum', sig: 'enum shop.Closed', text: 'enum Closed { NoLemons }', doc: 'Why.' }, { name: 'shop.Closed.why', kind: 'fn', sig: 'fn Closed.why() -> str' },
  { name: 'shop.lemons', kind: 'fn', sig: 'fn lemons(c: Closed) -> str fails { Closed, std.Malformed }', doc: 'Reads the `crate/{id}`, see [[Closed]].\n\n- one' }];
it('docs: what it does, what can go wrong, what to do', () => {
  const page = docs(parse(letter('when shop.Closed.NoLemons\nOut of <lemons>.\nYou can wait.')), { version: '0.1.0', code: CODE }, { title: 'shop', guides: [{ file: 'README.md', text: '# Shop\nSee [how](guides/how.md#go) and `lemons`.' }, { file: 'guides/how.md', text: '# How to\n## Go' }] });
  assert.match(page, /Reads the <code>crate\/{id}<\/code>, see <a href="#shop.Closed"><code>Closed<\/code><\/a>\.<\/p>\n<ul><li>one/); assert.match(page, /lemons\(c: <a href="#shop.Closed">Closed<\/a>\)/); assert.match(page, /Out of &#60;lemons&#62;/);
  assert.match(page, /href="#broken-shop-closed-nolemons">shop.Closed.NoLemons<\/a>, <a href="#broken-anything-else">std.Malformed/); assert.match(page, /<details><summary><a href="#shop.Closed"[^>]*>Closed<\/a><\/summary><ul><li><a href="#shop.Closed.why"[^>]*>why/);
  assert.match(page, /<a href="#guides-how-md-go">how<\/a> and <a href="#shop.lemons"><code>lemons/); assert.match(page, /<h1>shop <small>0\.1\.0/); assert.match(page, /Nobody has explained this one yet/);
  for (const [, to] of page.matchAll(/href="#([^"]+)"/g)) assert.ok(page.includes(`id="${to}"`), `nothing is at #${to}`);
});
it('docs: a library with no letters works too', () => { const page = docs(null, { code: CODE }, { title: 'lib' }); assert.doesNotMatch(page, /When it breaks/); assert.match(page, /Can go wrong with: <a href="#shop.Closed">shop.Closed<\/a>, std.Malformed/); });

const blood = !spawnSync('blood', ['--version']).error, trio = fileURLToPath(new URL('../sweat/examples/blood', import.meta.url));
it('for real: blood compiles the letters and the program sends them', { skip: !blood ? 'blood is not installed' : !existsSync(trio) && 'needs sweat next door' }, () => {
  const cwd = join(mkdtempSync(join(tmpdir(), 'tears-')), 'shop'); cpSync(trio, cwd, { recursive: true, filter: f => !/\/(out|\.blood|letters\.blood|docs\.html)$/.test(f) });
  const run = (...a) => { const r = spawnSync(a[0], a.slice(1), { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; }, tears = (...a) => run(process.execPath, fileURLToPath(new URL('cli.js', import.meta.url)), ...a);
  const app = process.platform === 'win32' ? 'shop.exe' : 'shop'; run('blood', 'pkg', 'fetch'); const wrote = tears('blood', 'shop.tears', 'shop.open', '--to', 'owner'); assert.equal(wrote.code, 0, wrote.out);
  const built = run('blood', 'build', '--dev', '-o', app); assert.equal(built.code, 0, built.out);
  rmSync(join(cwd, 'lemons.txt')); const lost = run(join(cwd, app)); assert.equal(lost.code, 1); assert.match(lost.out, /Dear owner,[^]*couldn't find lemons\.txt[^]*\(std\.sys\.IoError\.NotFound path=lemons\.txt\)/);
  const again = spawnSync(process.execPath, [fileURLToPath(new URL('cli.js', import.meta.url)), 'read', 'shop.tears'], { cwd, input: lost.out, encoding: 'utf8' }); assert.match(again.stdout, /Dear customer/);
  const made = tears('new', 'shop.open', '-o', 'new.tears'); assert.equal(made.code, 0, made.out); assert.equal(tears('new', 'shop.open', '-o', 'new.tears').code, 1);
  assert.doesNotMatch(tears('blood', 'new.tears', 'shop.open').out, /otherwise/); const check = run('blood', 'check'); assert.equal(check.code, 0, check.out);
  assert.equal(tears('docs', 'shop.tears', '--strict').code, 0); assert.equal(tears('docs', '.', '-o', 'lib.html').code, 0); assert.doesNotMatch(readFileSync(join(cwd, 'lib.html'), 'utf8'), /When it breaks/); assert.match(readFileSync(join(cwd, 'docs.html'), 'utf8'), /Opens the shop on port 3210/);
});
