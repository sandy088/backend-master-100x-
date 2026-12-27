// Pattern picker: hover previews, selection stays.
for (const f of $$('.terms')) {
  const [name, text] = $('.say', f).children;
  const show = l => { name.textContent = l.textContent.trim(); text.textContent = l.dataset.d; };
  const chosen = () => show($('label:has(:checked)', f));
  f.onchange = chosen;
  if (matchMedia('(hover:hover)').matches) {
    f.onpointerover = e => { const l = e.target.closest('.pick label'); if (l) show(l); };
    $('.pick', f).onpointerleave = chosen;
  }
}
const q = $('[name=q]');
if (q) {
  const rows = $$('.wall li');
  const run = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const r of rows) n += !(r.hidden = !words.every(w => r.dataset.t.includes(w)));
    live.textContent = $('#none').textContent = n ? '' : 'No skill matches that. Try a broader word';
    history.replaceState(null, '', q.value ? '?q=' + encodeURIComponent(q.value) : location.pathname);
  };
  q.value = new URLSearchParams(location.search).get('q') || '';
  q.oninput = run;
  if (q.value) run();
}
