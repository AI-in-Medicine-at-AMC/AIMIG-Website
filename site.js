(() => {
  const header = document.querySelector('.masthead');
  const menu = header.querySelector('.menu-toggle');
  const nav = header.querySelector('nav');

  function setOpen(open) {
    menu.setAttribute('aria-expanded', String(open));
    header.classList.toggle('is-open', open);
  }

  menu.addEventListener('click', event => {
    const open = !header.classList.contains('is-open');
    setOpen(open);
    if (open && event.detail === 0) nav.querySelector('a').focus();
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setOpen(false);
  });
  document.addEventListener('focusin', event => {
    if (!header.contains(event.target)) setOpen(false);
  });
  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('is-open')) {
      setOpen(false);
      menu.focus();
    }
  });
  matchMedia('(max-width: 820px)').addEventListener('change', () => setOpen(false));
  menu.hidden = false;
  header.classList.add('enhanced');

  // Directory links also work when previewing by opening the HTML directly.
  if (location.protocol === 'file:') {
    document.querySelectorAll('a[href^="second-opinion/"]').forEach(link => {
      if (link.pathname.endsWith('/')) link.pathname += 'index.html';
    });
  }
})();
