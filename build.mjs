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
// Each skill title morphs between the list and its page.
const css = (src('style.css') + skills.map(s => `.vt-${s.name}{view-transition-name:${s.name};width:fit-content}`).join('')).replace(/\n/g, '');
const js = { home: src('app.js') + src('home.js'), skill: src('app.js') + src('skill.js'), none: '' };
const sha = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

const icon = { copy: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="2"/><path d="M10.5 3.5a1.5 1.5 0 0 0-1.5-1H4A1.5 1.5 0 0 0 2.500 4v5a1.500 1.500 0 0 0 1 1.400"/></svg>',
  check: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.500 3.250 3.250L13 5"/></svg>',
  arrow: '<svg class="i ar" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  down: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.500v8M4.500 7.500 8 11l3.500-3.500M3 13.500h10"/></svg>' };
const mark = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect y="7" width="6" height="6" rx="1.500"/><rect x="7" width="6" height="6" rx="1.500"/><rect x="7" y="7" width="6" height="6" rx="1.500"/><rect x="7" y="14" width="6" height="6" rx="1.500"/><rect x="14" y="7" width="6" height="6" rx="1.500"/></svg>';
const copy = (id, word) => `<button type="button" data-copy="${esc(id)}" hidden><span class="sw">${icon.copy}${icon.check}</span><span>${word}</span></button>`;
const gh = cfg.repo && `https://github.com/${esc(cfg.repo)}`;
const top = `<header class="top"><a class="brand" href="/" translate="no">${mark}${esc(cfg.name)}</a><nav aria-label="Site"><a href="/#skills">Skills</a>${gh ? `<a href="${gh}">GitHub</a>` : ''}</nav></header>`;

const page = (kind, title, desc, url, body) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${sha(css)}; script-src ${js[kind] ? sha(js[kind]) : "'none'"}; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#0b5157">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<link rel="canonical" href="${esc(base + url)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/archivo.woff2" as="font" type="font/woff2" crossorigin>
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
  return `<div class="get" role="group" aria-label="Install ${esc(s.title)}"><div class="tabs">${ways.map(([n], i) => `<label class="l${k[i]}"><input class="${k[i]}" type="radio" name="way"${i ? '' : ' checked'}>${n}</label>`).join('')}</div>
${ways.map(([, c], i) => c ? `<div class="p p${k[i]}"><code id="cmd-${i}" tabindex="0" translate="no">${c.replace(/<span data-origin>/, '<b data-origin>').replace('</span>', '</b>')}</code>${copy(`cmd-${i}`, 'Copy')}</div>`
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
  const c = catalogue(s) || { path: 'the skill folder', rows: s.files.map(f => [f.path, kb(f.data.length)]) };
  const cap = t => t[0].toUpperCase() + t.slice(1);
  return `<fieldset class="terms"><legend>${c.rows.length} entries from ${esc(c.path)}</legend>
<div class="say"><strong>${esc(c.rows[0][0])}</strong><span>${esc(cap(c.rows[0][1]))}</span></div>
<div class="pick">${c.rows.map(([n, d], i) => `<label data-d="${esc(cap(d))}"><input type="radio" name="t-${s.name}"${i ? '' : ' checked'}>${esc(n)}</label>`).join('')}</div></fieldset>`;
};

const home = `<div class="field hero">${top}
<div id="content" tabindex="-1" class="pitch"><h1>Skills for backends that hold up under load</h1>
<div><p>Teach Claude Code to choose the right reliability pattern, then prove it works. Start with ${esc(skills[0].title.toLowerCase())}.</p>${install(skills[0])}</div></div>
<section class="sim" aria-label="Queue simulation"><div class="stage"><canvas role="img" aria-label="Squares, each one a request, line up in a queue and pass through 8 workers"></canvas></div>
<div class="desk"><div class="load"><label for="load"><span>Push the traffic</span><output id="rps" for="load">30 requests/s</output></label><input id="load" type="range" min="4" max="76" value="30" autocomplete="off"><small>Capacity, 40/s</small></div>
<label class="shed"><input id="shed" type="checkbox" role="switch" autocomplete="off"><span>Bound the queue<br>and shed the rest</span></label>
<dl class="read"><div><dt>Waiting</dt><dd id="wait">0</dd></div><div><dt>p95 latency</dt><dd id="p95">0 ms</dd></div><div><dt>Rejected</dt><dd id="drop">0/s</dd></div></dl></div>
<div class="note"><span>A live simulation in your browser: random arrivals, 8 workers, 200 ms average work. A model, not a benchmark.</span><button id="play" type="button"><span>Pause</span></button></div></section></div>
<section class="shelf" id="skills"><h2>Look inside before you install</h2>
${skills.length >= FILTER_FROM ? '<label class="filter">Filter skills<input name="q" type="search" autocomplete="off" spellcheck="false"></label>' : ''}
<ul class="list">
${skills.map(s => `<li class="row" data-t="${esc((s.name + ' ' + s.title + ' ' + s.description).toLowerCase())}">
<div><h3><a class="vt-${s.name}" href="/${s.name}/">${esc(s.title)}</a></h3><p>${esc(s.summary)}</p><p>Costs ~${num(s.cost[0])} tokens until Claude needs it, then ~${num(s.cost[1])}.</p>
<div class="go"><a class="btn" href="/${s.name}/">Read and install${icon.arrow}</a><a class="btn q" href="/${s.name}.zip" download aria-label="Download ${esc(s.title)} zip">${icon.down}Zip</a></div></div>
${terms(s)}</li>`).join('\n')}
</ul><p id="none"></p></section>`;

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
  const all = groups.flatMap(g => g[1]), max = Math.max(...groups.slice(0, 3).flatMap(g => g[1].map(e => e.n)));
  const id = e => esc(e.path), href = e => '#' + esc(encodeURI(e.path)), name = e => esc(e.label || e.path);
  return `<div class="field">${top}<div id="content" tabindex="-1" class="cover"><div><h1 class="vt-${s.name}">${esc(s.title)}</h1><p>${esc(s.summary)}</p></div>${install(s)}</div></div>
<div class="desk2"><nav class="tree" aria-label="Files">${groups.map(([t, es, n]) => `<h2>${t}${n ? `<span>~${num(n)} tokens</span>` : ''}</h2><ul>${es.map(e => `<li><a href="${href(e)}"><span>${name(e)}${n ? (es.length > 1 ? `<em>~${num(e.n)}</em>` : '') : `<em>${kb(e.bytes)}</em>`}</span>${n ? `<svg viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="3"/><rect width="${(e.n / max * 100).toFixed(1)}" height="3"/></svg>` : ''}</a></li>`).join('')}</ul>`).join('')}</nav>
<div class="panes">${all.map((e, i) => { const nx = all[i + 1]; return `<section class="pane" id="${id(e)}"><div class="bar"><h2>${name(e)}</h2>${copy('doc-' + i, 'Copy text')}</div><div class="doc" id="doc-${i}">${e.doc}</div>${nx ? `<a class="next" href="${href(nx)}"><span><span>Next file</span>${name(nx)}</span>${icon.arrow}</a>` : ''}</section>`; }).join('\n')}</div></div>`;
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const write = (p, d) => { fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true }); fs.writeFileSync(path.join(out, p), d); };
write('index.html', page('home', `${cfg.name}: backend skills for Claude Code`, 'Read, download and install backend engineering skills for Claude Code', '/', home));
write('404.html', page('none', `Not found | ${cfg.name}`, 'Page not found', '/404', `<div class="field">${top}<div id="content" tabindex="-1" class="lost"><h1>No skill at this address</h1><a href="/">See all skills</a></div></div>`));
for (const s of skills) {
  write(`${s.name}/index.html`, page('skill', `${s.title} skill | ${cfg.name}`, s.summary, `/${s.name}/`, detail(s)));
  write(`${s.name}.zip`, zipSync(Object.fromEntries(s.files.map(f => [`${s.name}/${f.path}`, new Uint8Array(f.data)])), { mtime: new Date(2026, 0, 1) }));
  execFileSync('tar', ['-czf', path.join(out, `${s.name}.tar.gz`), '-C', path.join(root, 'skills'), ...s.files.map(f => `${s.name}/${f.path}`)], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
}
fs.copyFileSync(path.join(root, 'src/archivo.woff2'), path.join(out, 'archivo.woff2'));
write('icon.svg', mark.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" fill="#0b5157"'));
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...skills.map(s => `/${s.name}/`)].map(u => `<url><loc>${esc(base + u)}</loc></url>`).join('')}</urlset>\n`);
console.log(`${skills.length} skills built for ${base}`);
if (base.includes('localhost')) console.log('Set "url" in site.config.json (or SITE_URL) before you deploy');
