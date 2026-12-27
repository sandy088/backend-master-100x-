// skills/<name>/ -> .claude-plugin/marketplace.json + plugins/<name>/ (for Claude) and dist/ (the site)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { zipSync } from 'fflate';

const root = import.meta.dirname, out = path.join(root, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const base = (process.env.SITE_URL || cfg.url || 'http://localhost:4173').replace(/\/$/, '');
const FILTER_FROM = 6; // a search box is noise below this many skills

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fail = m => { console.error('Build failed: ' + m); process.exit(1); };
const num = n => n.toLocaleString('en-US');
const tokens = bytes => Math.round(bytes / 4 / 10) * 10; // estimate: ~4 bytes per token
const kb = n => n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;

// Skill text is untrusted markup: show raw HTML as text, allow only http(s) links.
marked.use({ renderer: {
  html: t => esc(t.text),
  image: t => esc(t.text),
  link(t) {
    const text = this.parser.parseInline(t.tokens);
    return /^https?:\/\//i.test(t.href) ? `<a href="${esc(t.href)}" rel="noopener">${text}</a>` : `<code>${text}</code>`;
  },
} });

function walk(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => {
    const p = path.posix.join(rel, e.name);
    if (e.name === '.DS_Store' || e.name === '__pycache__') return [];
    if (e.isSymbolicLink()) fail(`${path.join(dir, p)} is a symlink; copy the real file in`);
    if (/^\.env|\.(pem|key)$/i.test(e.name)) fail(`${path.join(dir, p)} looks like a secret`);
    return e.isDirectory() ? walk(dir, p) : [p];
  });
}

function frontmatter(text, name) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) fail(`skills/${name}/SKILL.md has no frontmatter`);
  const get = key => {
    const lines = m[1].split(/\r?\n/), i = lines.findIndex(l => l.startsWith(key + ':'));
    if (i < 0) return '';
    let v = lines[i].slice(key.length + 1).trim().replace(/^[>|][+-]?$/, '');
    for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) v += ' ' + lines[j].trim();
    v = v.trim();
    return /^"(.*)"$/.test(v) ? JSON.parse(v) : v.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
  };
  return { name: get('name'), description: get('description'), body: text.slice(m[0].length) };
}

const skills = fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true }).filter(e => e.isDirectory()).map(({ name }) => {
  const dir = path.join(root, 'skills', name);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) fail(`skills/${name}: use lowercase letters, numbers and hyphens`);
  if (!fs.existsSync(path.join(dir, 'SKILL.md'))) fail(`skills/${name} has no SKILL.md`);
  const files = walk(dir).sort((a, b) => (b === 'SKILL.md') - (a === 'SKILL.md') || a.localeCompare(b))
    .map(p => ({ path: p, data: fs.readFileSync(path.join(dir, p)) }));
  const fm = frontmatter(files[0].data.toString(), name);
  if (fm.name !== name) fail(`skills/${name}: frontmatter name is "${fm.name}", it must match the folder`);
  if (!fm.description || fm.description.length > 1024) fail(`skills/${name}: description must be 1 to 1024 characters`);
  const [, summary, rest] = fm.description.match(/^(.*?[.!?])(?:\s+(.*))?$/s) || [, fm.description, ''];
  const always = tokens(Buffer.byteLength(name + fm.description));
  const trigger = tokens(Buffer.byteLength(fm.body));
  const refs = tokens(files.filter(f => f.path !== 'SKILL.md' && f.path.endsWith('.md')).reduce((n, f) => n + f.data.length, 0));
  const words = name.replaceAll('-', ' ');
  return { name, title: words[0].toUpperCase() + words.slice(1), summary, rest, files, body: fm.body, description: fm.description, cost: [always, trigger, refs] };
}).sort((a, b) => a.name.localeCompare(b.name));
if (!skills.length) fail('no skills found');

fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
fs.writeFileSync(path.join(root, '.claude-plugin/marketplace.json'), JSON.stringify({
  name: cfg.marketplace,
  description: 'Backend engineering skills for Claude Code',
  owner: { name: cfg.owner },
  plugins: skills.map(s => ({ name: s.name, source: `./plugins/${s.name}`, description: s.summary, author: { name: cfg.owner }, category: 'development' })),
}, null, 2) + '\n');
fs.rmSync(path.join(root, 'plugins'), { recursive: true, force: true });
for (const s of skills) {
  const dir = path.join(root, 'plugins', s.name);
  fs.cpSync(path.join(root, 'skills', s.name), path.join(dir, 'skills', s.name), { recursive: true, filter: f => !/\.DS_Store$|__pycache__/.test(f) });
  fs.mkdirSync(path.join(dir, '.claude-plugin'));
  fs.writeFileSync(path.join(dir, '.claude-plugin/plugin.json'), JSON.stringify({
    name: s.name, description: s.summary, author: { name: cfg.owner }, ...(cfg.repo && { repository: `https://github.com/${cfg.repo}` }), ...(cfg.license && { license: cfg.license }),
  }, null, 2) + '\n');
  fs.copyFileSync(path.join(root, 'src/icon.png'), path.join(dir, '.claude-plugin/icon.png'));
  fs.writeFileSync(path.join(dir, 'README.md'), `# ${s.title}\n\n${s.description}\n\n## Use\n\nInstall the plugin, start a new Claude Code session, then describe the work or type \`/${s.name}:${s.name}\`. It adds one skill made of ${s.files.length} files, with no hooks, MCP servers or background processes.\n`);
}

const src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
// Posters: one flat colour, black line art, drawn at build time. A skill without a "looks" entry takes the next of these.
const SPARE = [['#f5c21b', 'curves'], ['#ffb3cf', 'flow'], ['#9fd9c4', 'curves'], ['#d9c8f5', 'flow']];
let spare = 0;
for (const s of skills) [s.colour, s.art] = cfg.looks?.[s.name] || SPARE[spare++ % SPARE.length];
const n2 = n => +n.toFixed(2);
const ART = {
  // Many requests, one bounded passage: backpressure.
  flow: Array.from({ length: 48 }, (_, i) => { const t = (i + .5) / 48, y = n2(t * 100), g = n2(50 + (t - .5) * 17); return `M0 ${y}C30 ${y} 38 ${g} 58 ${g}S80 ${y} 100 ${y}`; }),
  // Response time against utilisation, 1 + k * u / (1 - u), as service times get more variable (Pollaczek-Khinchine).
  curves: Array.from({ length: 44 }, (_, i) => {
    const k = .012 * 1.13 ** i, top = 9, end = top / (top + k);
    return 'M' + Array.from({ length: 45 }, (_, j) => { const u = end * (1 - (1 - j / 44) ** 2.2); return `${n2(u * 100)} ${n2(99.6 - k * u / (1 - u) / top * 99.6)}`; }).join(' ');
  }),
};
const art = s => `<svg class="art ${s.art}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${ART[s.art].join('')}"/></svg>`;
// The poster on the list opens into the header of its page.
const css = (src('style.css') + skills.map(s => `.s-${s.name}{--c:${s.colour}}.poster.s-${s.name}{view-transition-name:${s.name}}`).join('')).replace(/\n/g, '');
const js = { home: src('app.js') + src('home.js'), skill: src('app.js') + src('skill.js'), none: '' };
const sha = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

const icon = { copy: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="2"/><path d="M10.5 3.5a1.5 1.5 0 0 0-1.5-1H4A1.5 1.5 0 0 0 2.500 4v5a1.500 1.500 0 0 0 1 1.400"/></svg>',
  check: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.500 3.250 3.250L13 5"/></svg>',
  down: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.500v8M4.500 7.500 8 11l3.500-3.500M3 13.500h10"/></svg>' };
const copy = (id, word) => `<button type="button" data-copy="${esc(id)}" hidden><span class="sw">${icon.copy}${icon.check}</span><span>${word}</span></button>`;
const gh = cfg.repo && `https://github.com/${esc(cfg.repo)}`;
const top = `<header class="top"><a href="/" translate="no">${esc(cfg.name)}</a><nav aria-label="Site"><a href="/#inside">Index</a>${gh ? `<a href="${gh}">GitHub</a>` : ''}</nav></header>`;

const page = (kind, title, desc, url, body, colour = '#ffffff') => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${sha(css)}; script-src ${js[kind] ? sha(js[kind]) : "'none'"}; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${colour}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<link rel="canonical" href="${esc(base + url)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/font.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<main>
${body}
</main>
<footer><p>Token counts are estimates at 4 bytes per token. Skills run with your permissions, so read one before you install it.</p><p>${cfg.license ? (gh ? `<a href="${gh}/blob/main/LICENSE">${esc(cfg.license)} licence</a>. ` : `${esc(cfg.license)} licence. `) : ''}Not affiliated with Anthropic.</p></footer>
<p class="sr" role="status"></p>
${js[kind] ? `<script type="module">${js[kind]}</script>` : ''}
</body>
</html>
`;

function install(s) {
  const ways = [
    cfg.repo && ['Claude Code', `/plugin install ${s.name} --marketplace ${esc(cfg.repo)}`],
    ['Terminal', `mkdir -p ~/.claude/skills &amp;&amp; curl -fsSL <span data-origin>${esc(base)}</span>/${s.name}.tar.gz | tar -xz -C ~/.claude/skills`],
    ['Zip'],
  ].filter(Boolean);
  const k = 'abc';
  return `<div class="get" role="group" aria-label="Install ${esc(s.title)}"><div class="tabs">${ways.map(([n], i) => `<label class="l${k[i]}"><input class="${k[i]}" type="radio" name="way-${s.name}"${i ? '' : ' checked'}>${n}</label>`).join('')}</div>
${ways.map(([, c], i) => c ? `<div class="p p${k[i]}"><code id="cmd-${s.name}-${i}" tabindex="0" translate="no">${c.replace(/<span data-origin>/, '<b data-origin>').replace('</span>', '</b>')}</code>${copy(`cmd-${s.name}-${i}`, 'Copy')}</div>`
    : `<div class="p p${k[i]}"><span>${s.files.length} files, unzip into ~/.claude/skills</span><a href="/${s.name}.zip" download>${icon.down}Download</a></div>`).join('')}</div>`;
}

// The longest two-column table in a skill's references is its own best summary.
function catalogue(s) {
  const plain = t => t.replace(/[`*]/g, '').trim();
  return s.files.filter(f => f.path.endsWith('.md')).flatMap(f => marked.lexer(f.data.toString()).filter(t => t.type === 'table' && t.header.length >= 2)
    .map(t => ({ path: f.path, rows: t.rows.map(r => [plain(r[0].text), plain(r[1].text)]) })))
    .sort((a, b) => b.rows.length - a.rows.length)[0];
}
const terms = s => {
  const c = catalogue(s);
  const cap = t => t[0].toUpperCase() + t.slice(1);
  return `<fieldset class="terms s-${s.name}"><legend>${esc(s.title)}<span>${c.rows.length} entries</span></legend>
<div class="say"><strong>${esc(c.rows[0][0])}</strong><span>${esc(cap(c.rows[0][1]))}</span></div>
<div class="pick">${c.rows.map(([n, d], i) => `<label data-d="${esc(cap(d))}"><input type="radio" name="t-${s.name}"${i ? '' : ' checked'}>${esc(n)}</label>`).join(' ')}</div></fieldset>`;
};

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][skills.length] || skills.length;
const home = `${top}
<div id="content" tabindex="-1"><h1 class="big">Backends that hold</h1>
<div class="intro"><p>${COUNT} skills that teach Claude Code to pick the right reliability pattern, then prove it works under load.</p><p>Free to read, copy and install.</p></div></div>
${skills.length >= FILTER_FROM ? '<label class="filter">Filter skills<input name="q" type="search" autocomplete="off" spellcheck="false"></label>' : ''}
<ul class="wall">
${skills.map(s => `<li data-t="${esc((s.name + ' ' + s.title + ' ' + s.description).toLowerCase())}"><a class="poster s-${s.name}" href="/${s.name}/">${art(s)}<h2>${esc(s.title)}</h2></a>
<div class="tag"><p>${esc(s.summary)} <a href="/${s.name}/">Read all ${s.files.length} files</a></p>${install(s)}</div></li>`).join('\n')}
</ul><p id="none"></p>
<section class="index" id="inside"><h2>What Claude learns</h2>
${skills.filter(catalogue).map(terms).join('\n')}</section>`;

const isText = d => !d.includes(0);
let tables = 0;
// Page headings own h1 and h2, so document headings shift down two levels.
const md = t => marked.parse(t).replace(/<(\/?)h([1-6])>/g, (_, c, n) => `<${c}h${Math.min(6, +n + 2)}>`)
  .replace(/<table>/g, () => `<div class="scroll" tabindex="0" role="region" aria-label="Table ${++tables}"><table>`).replace(/<\/table>/g, '</table></div>');
function detail(s) {
  const size = f => f.path === 'SKILL.md' ? s.cost[1] : tokens(f.data.length);
  const refs = s.files.filter(f => f.path !== 'SKILL.md' && f.path.endsWith('.md'));
  const rest = s.files.filter(f => f.path !== 'SKILL.md' && !f.path.endsWith('.md'));
  const about = { path: 'description', label: 'Name and description', doc: `<p>${esc(s.description)}</p>`, n: s.cost[0] };
  const entry = f => ({ path: f.path, n: size(f), raw: f.data, bytes: f.data.length, doc: !isText(f.data) ? '<p>Binary file, included in the download.</p>'
    : f.path.endsWith('.md') ? md(f.path === 'SKILL.md' ? s.body : f.data.toString()) : `<pre tabindex="0"><code>${esc(f.data)}</code></pre>` });
  const groups = [['Always in context', [about], s.cost[0]], ['When the skill runs', [entry(s.files[0])], s.cost[1]], ['Only if needed', refs.map(entry), s.cost[2]], ['Bundled files', rest.map(entry)]].filter(g => g[1].length);
  const all = groups.flatMap(g => g[1]);
  const id = e => esc(e.path), href = e => '#' + esc(encodeURI(e.path)), name = e => esc(e.label || e.path);
  return `<div class="poster cover s-${s.name}">${art(s)}${top}<h1 id="content" tabindex="-1">${esc(s.title)}</h1></div>
<div class="lead"><p>${esc(s.summary)}</p>${install(s)}</div>
<div class="reader s-${s.name}"><nav class="tree" aria-label="Files">${groups.map(([t, es, n]) => `<h2>${t}${n ? `<span>~${num(n)} tokens</span>` : ''}</h2><ul>${es.map(e => `<li><a href="${href(e)}">${name(e)}</a></li>`).join('')}</ul>`).join('')}</nav>
<div class="panes">${all.map((e, i) => { const nx = all[i + 1]; return `<section class="pane" id="${id(e)}"><div class="bar"><h2>${name(e)}</h2>${copy('doc-' + i, 'Copy text')}</div><div class="doc" id="doc-${i}">${e.doc}</div>${nx ? `<a class="next" href="${href(nx)}"><span>${name(nx)}</span><small>Next file</small></a>` : ''}</section>`; }).join('\n')}</div></div>`;
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const write = (p, d) => { fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true }); fs.writeFileSync(path.join(out, p), d); };
write('index.html', page('home', `${cfg.name}: backend skills for Claude Code`, 'Read, download and install backend engineering skills for Claude Code', '/', home));
write('404.html', page('none', `Not found | ${cfg.name}`, 'Page not found', '/404', `${top}<div id="content" tabindex="-1" class="lost"><h1 class="big">Not here</h1><p><a href="/">See all skills</a></p></div>`));
for (const s of skills) {
  write(`${s.name}/index.html`, page('skill', `${s.title} skill | ${cfg.name}`, s.summary, `/${s.name}/`, detail(s), s.colour));
  write(`${s.name}.zip`, zipSync(Object.fromEntries(s.files.map(f => [`${s.name}/${f.path}`, new Uint8Array(f.data)])), { mtime: new Date(2026, 0, 1) }));
  execFileSync('tar', ['-czf', path.join(out, `${s.name}.tar.gz`), '-C', path.join(root, 'skills'), ...s.files.map(f => `${s.name}/${f.path}`)], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
}
fs.copyFileSync(path.join(root, 'src/font.woff2'), path.join(out, 'font.woff2'));
write('icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#ff4b24" d="M0 0h32v32H0z"/><path fill="none" stroke="#111" stroke-width="2" d="M0 6c11 0 11 7 16 7s5-7 16-7M0 11c11 0 11 4 16 4s5-4 16-4M0 16h32M0 21c11 0 11-4 16-4s5 4 16 4M0 26c11 0 11-7 16-7s5 7 16 7"/></svg>`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...skills.map(s => `/${s.name}/`)].map(u => `<url><loc>${esc(base + u)}</loc></url>`).join('')}</urlset>\n`);
console.log(`${skills.length} skills built for ${base}`);
if (base.includes('localhost')) console.log('Set "url" in site.config.json (or SITE_URL) before you deploy');
