// Commands follow whatever host serves the page, so previews and custom domains just work.
for (const el of document.querySelectorAll('[data-origin]')) el.textContent = location.origin;
const live = document.querySelector('[role=status]');
for (const b of document.querySelectorAll('.cmd button')) {
  b.hidden = false;
  b.onclick = async () => {
    const code = b.previousElementSibling;
    try {
      await navigator.clipboard.writeText(code.textContent);
      b.textContent = 'Copied'; b.classList.add('ok'); live.textContent = 'Command copied';
    } catch {
      getSelection().selectAllChildren(code);
      b.textContent = 'Selected'; live.textContent = 'Copy was blocked. The command is selected, copy it from the keyboard';
    }
    clearTimeout(b.t);
    b.t = setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('ok'); live.textContent = ''; }, 2000);
  };
}
const q = document.querySelector('[name=q]');
if (q) {
  const rows = [...document.querySelectorAll('.row')];
  const run = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const r of rows) n += !(r.hidden = !words.every(w => r.dataset.t.includes(w)));
    live.textContent = document.querySelector('#none').textContent = n ? '' : 'No skill matches that. Try a broader word';
    history.replaceState(null, '', q.value ? '?q=' + encodeURIComponent(q.value) : location.pathname);
  };
  q.value = new URLSearchParams(location.search).get('q') || '';
  q.oninput = run;
  if (q.value) run();
}
