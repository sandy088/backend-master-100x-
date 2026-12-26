// File reader: one file at a time, addressable by hash. Without JS every file is simply listed.
const panes = $$('.pane'), links = $$('.tree a');
const open = jump => {
  let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  const p = panes.find(x => x.id === id) || panes.find(x => x.id === 'SKILL.md');
  for (const x of panes) x.hidden = x !== p;
  for (const a of links) a.hash === '#' + encodeURI(p.id) || decodeURIComponent(a.hash.slice(1)) === p.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  if (jump) p.scrollIntoView();
};
onhashchange = () => open(true);
open(!!location.hash);
