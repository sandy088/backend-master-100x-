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

const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8').replace(/\n/g, '');
const js = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const sha = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const csp = `default-src 'none'; style-src ${sha(css)}; script-src ${sha(js)}; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'`;

const page = (title, desc, url, main) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#f3f6f5" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#121716" media="(prefers-color-scheme:dark)">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<link rel="canonical" href="${esc(base + url)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/grotesk.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap"><a class="brand" href="/" translate="no">${esc(cfg.name)}</a>${cfg.repo ? `<a href="https://github.com/${esc(cfg.repo)}">GitHub</a>` : ''}</div></header>
<main id="main" class="wrap">
${main}
</main>
<footer><div class="wrap"><p>Token counts are estimates at 4 bytes per token. Skills run with your permissions, so read one before you install it</p><p>${cfg.license ? `${cfg.repo ? `<a href="https://github.com/${esc(cfg.repo)}/blob/main/LICENSE">${esc(cfg.license)} licence</a>` : `${esc(cfg.license)} licence`}. ` : ''}Not affiliated with Anthropic</p></div></footer>
<p class="sr" role="status"></p>
<script type="module">${js}</script>
</body>
</html>
`;

const cmd = html => `<div class="cmd"><code translate="no">${html}</code><button type="button" hidden>Copy</button></div>`;
const curl = s => cmd(`mkdir -p ~/.claude/skills &amp;&amp; curl <span class="nb">-fsSL</span> <span data-origin>${esc(base)}</span>/${s.name}.tar.gz | tar <span class="nb">-xz</span> <span class="nb">-C</span> ~/.claude/skills`);
const LABELS = ['Always in context', 'When the skill triggers', 'References, if needed'];
function cost(s) {
  const total = s.cost.reduce((a, b) => a + b, 0);
  let x = 0;
  const bars = s.cost.map((n, i) => { const w = n / total * 100, r = `<rect class="k${i + 1}" x="${x.toFixed(2)}" width="${w.toFixed(2)}" height="20"/>`; x += w; return r; }).join('');
  return `<div class="cost"><svg class="bar" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>
<dl>${s.cost.map((n, i) => `<dt class="k${i + 1}">${LABELS[i]}</dt><dd>~${num(n)} tokens</dd>`).join('')}</dl></div>`;
}

const home = `<div class="intro"><h1>Backend skills for Claude Code</h1>
<p class="lede">Read every file, see what each skill costs in context, then install it with one command</p>
${skills.length >= FILTER_FROM ? '<label class="filter">Filter skills<input name="q" type="search" autocomplete="off" spellcheck="false"></label>' : ''}</div>
<ul class="list">
${skills.map(s => `<li class="row" data-t="${esc((s.name + ' ' + s.title + ' ' + s.description).toLowerCase())}">
<div><h2><a href="/${s.name}/">${esc(s.title)}</a></h2><p>${esc(s.summary)}</p>
<div class="links"><a href="/${s.name}/">Read the ${s.files.length} files</a><a href="/${s.name}.zip" download>Download zip</a></div></div>
<div>${cost(s)}${curl(s)}</div></li>`).join('\n')}
</ul><p id="none"></p>`;

const isText = d => !d.includes(0);
let tables = 0;
const md = t => marked.parse(t).replace(/<table>/g, () => `<div class="scroll" tabindex="0" role="region" aria-label="Table ${++tables}"><table>`).replace(/<\/table>/g, '</table></div>');
const detail = s => `<div class="head"><a class="crumb" href="/">All skills</a><h1>${esc(s.title)}</h1><p class="lede">${esc(s.summary)}</p></div>
<div class="cols"><section class="files"><h2>What’s inside</h2>
${s.files.map((f, i) => `<details${i ? '' : ' open'}><summary><span>${esc(f.path)}</span><span>${kb(f.data.length)}</span></summary><div class="doc">${
  !isText(f.data) ? '<p>Binary file, included in the download</p>'
  : f.path.endsWith('.md') ? md(i ? f.data.toString() : s.body)
  : `<pre tabindex="0"><code>${esc(f.data)}</code></pre>`}</div></details>`).join('\n')}
</section>
<aside><section><h2>Install</h2>${curl(s)}<p>Adds it to every project on this machine. Start a new Claude Code session, then ask for the work or type <code translate="no">/${s.name}</code></p>
<a class="zip" href="/${s.name}.zip" download>Download zip</a></section>
${cfg.repo ? `<section><h2>Install as a plugin</h2><p>Run both inside Claude Code</p>${cmd(`/plugin marketplace add ${esc(cfg.repo)}`)}${cmd(`/plugin install ${s.name}@${esc(cfg.marketplace)}`)}</section>` : ''}
<section><h2>Context cost</h2>${cost(s)}</section>
${s.rest ? `<section><h2>When Claude uses it</h2><p>${esc(s.rest)}</p></section>` : ''}</aside></div>`;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const write = (p, d) => { fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true }); fs.writeFileSync(path.join(out, p), d); };
write('index.html', page(`${cfg.name}: backend skills for Claude Code`, 'Read, download and install backend engineering skills for Claude Code', '/', home));
write('404.html', page(`Not found | ${cfg.name}`, 'Page not found', '/404', '<div class="intro"><h1>No skill at this address</h1><p class="lede"><a href="/">See all skills</a></p></div>'));
for (const s of skills) {
  write(`${s.name}/index.html`, page(`${s.title} skill | ${cfg.name}`, s.summary, `/${s.name}/`, detail(s)));
  write(`${s.name}.zip`, zipSync(Object.fromEntries(s.files.map(f => [`${s.name}/${f.path}`, new Uint8Array(f.data)])), { mtime: new Date(2026, 0, 1) }));
  execFileSync('tar', ['-czf', path.join(out, `${s.name}.tar.gz`), '-C', path.join(root, 'skills'), ...s.files.map(f => `${s.name}/${f.path}`)], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
}
fs.copyFileSync(path.join(root, 'node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2'), path.join(out, 'grotesk.woff2'));
write('icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#b8321a" d="M2 6h4v12H2z"/><path fill="#6d8a82" d="M7 6h6v12H7z"/><path fill="#c3d1cd" d="M14 6h8v12h-8z"/></svg>');
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...skills.map(s => `/${s.name}/`)].map(u => `<url><loc>${esc(base + u)}</loc></url>`).join('')}</urlset>\n`);
console.log(`${skills.length} skills built for ${base}`);
if (base.includes('localhost')) console.log('Set "url" in site.config.json (or SITE_URL) before you deploy');
