const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Commands follow whatever host serves the page, so previews and custom domains just work.
for (const el of $$('[data-origin]')) el.textContent = location.origin;
const live = $('[role=status]');
for (const b of $$('[data-copy]')) {
  b.hidden = false;
  const word = b.lastElementChild, was = word.textContent;
  b.onclick = async () => {
    const src = document.getElementById(b.dataset.copy);
    try {
      await navigator.clipboard.writeText(src.textContent);
      b.classList.add('ok'); word.textContent = live.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(src);
      word.textContent = 'Selected'; live.textContent = 'Copy was blocked. The text is selected, copy it from the keyboard';
    }
    clearTimeout(b.t);
    b.t = setTimeout(() => { b.classList.remove('ok'); word.textContent = was; live.textContent = ''; }, 1800);
  };
}
