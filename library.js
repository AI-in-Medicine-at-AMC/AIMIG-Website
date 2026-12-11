(() => {
  const sidebar = document.querySelector('.library-sidebar');
  const layout = document.querySelector('.library-layout');
  const select = document.querySelector('.mobile-filter select');
  const search = document.querySelector('.library-search input');
  const clear = document.querySelector('.clear-search');
  const summary = document.querySelector('.library-summary');
  const count = document.getElementById('result-count');
  const empty = document.querySelector('.library-empty');
  const saveButton = document.getElementById('save-button').content.firstElementChild;
  const storageKey = 'aimig.saved-resources';
  const filters = new Map();
  let saved = readSaved();

  // Both layouts share the labels, order and values defined in the select.
  function addGroup(label, options) {
    const heading = document.createElement('p');
    heading.className = 'filter-label';
    heading.textContent = label;
    const list = document.createElement('div');
    list.className = 'filter-list';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', label);
    for (const option of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'filter-option';
      const name = document.createElement('span');
      name.textContent = option.text;
      const badge = document.createElement('span');
      badge.className = 'filter-count';
      button.append(name, badge);
      button.addEventListener('click', () => {
        select.value = option.value;
        applyFilters();
      });
      filters.set(option.value, { button, badge });
      list.append(button);
    }
    sidebar.append(heading, list);
  }

  addGroup('Browse', select.querySelectorAll(':scope > option'));
  for (const group of select.querySelectorAll('optgroup')) {
    addGroup(group.label, group.children);
  }

  function readSaved() {
    try {
      const values = JSON.parse(localStorage.getItem(storageKey));
      return new Set(Array.isArray(values) ? values : []);
    } catch {
      return new Set();
    }
  }

  const resources = Array.from(document.querySelectorAll('.resource-row'), row => {
    const link = row.querySelector('.resource-link');
    const key = link.getAttribute('href');
    const button = saveButton.cloneNode(true);
    button.setAttribute('aria-label', 'Save ' + link.textContent);
    button.addEventListener('click', () => toggleSaved(key, button));
    row.querySelector('.resource-arrow').before(button);
    const { category, path } = row.dataset;
    const text = [row.textContent, link.hostname, category, path].join(' ').toLowerCase();
    return { row, text, key, button, category, path };
  });

  function toggleSaved(key, button) {
    if (saved.has(key)) saved.delete(key);
    else saved.add(key);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
    } catch {
      document.querySelector('.save-notice').hidden = false;
    }
    render();
    // Keep keyboard focus in the list when removing an item from Saved.
    if (select.value === 'saved') {
      const remaining = resources.filter(item => !item.row.hidden);
      const next = remaining.find(item => button.compareDocumentPosition(item.button) & Node.DOCUMENT_POSITION_FOLLOWING);
      const target = next || remaining.at(-1);
      (target ? target.button : empty.querySelector('button')).focus();
    }
  }

  function render() {
    const category = select.value;
    const query = search.value.trim().toLowerCase();
    const terms = query.split(/\s+/);
    const totals = new Map(Array.from(filters.keys(), value => [value, 0]));

    for (const item of resources) {
      const bookmarked = saved.has(item.key);
      item.button.setAttribute('aria-pressed', String(bookmarked));
      item.button.title = bookmarked ? 'Remove from saved' : 'Save resource';
      const matches = terms.every(term => item.text.includes(term));
      const groups = ['all', item.category];
      if (item.path) groups.push(item.path);
      if (bookmarked) groups.push('saved');
      item.row.hidden = !matches || !groups.includes(category);
      if (matches) {
        for (const group of groups) totals.set(group, totals.get(group) + 1);
      }
    }

    for (const [value, { button, badge }] of filters) {
      button.setAttribute('aria-pressed', String(category === value));
      badge.textContent = totals.get(value);
    }
    const total = totals.get(category);
    count.textContent = total + (total === 1 ? ' resource' : ' resources');
    clear.hidden = !search.value;
    summary.querySelector('.reset-filters').hidden = category === 'all' && !query;
    empty.hidden = total > 0;
    if (!total) {
      const noSaves = category === 'saved' && !query;
      empty.querySelector('h2').textContent = noSaves ? 'No saved resources yet' : 'No matching resources';
      empty.querySelector('p').textContent = noSaves
        ? 'Select the bookmark next to a resource to keep it here on this device.'
        : 'Try another search term or choose a different category.';
    }
  }

  // Keep all keystrokes from a search in one history entry.
  let editing = false;
  function applyFilters(typing = false) {
    // Record the new URL before scrolling or hiding rows so Back restores
    // the previous reading position, even when the new list is very short.
    const url = new URL(location.href);
    const query = search.value.trim();
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    if (select.value !== 'all') url.searchParams.set('category', select.value);
    else url.searchParams.delete('category');
    if (!typing) editing = false;
    if (url.href !== location.href) {
      try {
        if (typing && editing) history.replaceState(null, '', url);
        else history.pushState(null, '', url);
        editing = typing;
      } catch (error) {
        // Some browsers limit URL changes when the file is opened directly.
        if (location.protocol !== 'file:') throw error;
      }
    }
    if (layout.getBoundingClientRect().top < document.querySelector('.masthead').offsetHeight) {
      layout.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    render();
    if (!typing) revealFilter();
  }

  // Only scroll the filter pane, leaving the page's position to the browser.
  function revealFilter() {
    if (!sidebar.clientHeight) return;
    const { button } = filters.get(select.value);
    const top = button.offsetTop;
    const bottom = top + button.offsetHeight;
    if (select.value === 'all') sidebar.scrollTop = 0;
    else if (top < sidebar.scrollTop) sidebar.scrollTop = top;
    else if (bottom > sidebar.scrollTop + sidebar.clientHeight) sidebar.scrollTop = bottom - sidebar.clientHeight;
  }

  function readLocation() {
    const params = new URLSearchParams(location.search);
    const category = params.get('category');
    select.value = filters.has(category) ? category : 'all';
    search.value = params.get('q') || '';
    editing = false;
    render();
    revealFilter();
  }

  select.addEventListener('change', () => applyFilters());
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && event.target !== search) {
      event.preventDefault();
      search.focus();
      search.select();
    }
  });
  search.addEventListener('input', () => applyFilters(true));
  search.addEventListener('change', () => { editing = false; });
  clear.addEventListener('click', () => {
    search.value = '';
    search.focus();
    applyFilters();
  });
  document.querySelectorAll('.reset-filters').forEach(button => {
    button.addEventListener('click', () => {
      select.value = 'all';
      search.value = '';
      search.focus();
      applyFilters();
    });
  });
  window.addEventListener('popstate', readLocation);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) {
      saved = readSaved();
      render();
    }
  });
  sidebar.hidden = false;
  readLocation();
  document.fonts.ready.then(revealFilter);
  window.addEventListener('resize', revealFilter);
  summary.hidden = false;
  document.querySelector('.save-help').hidden = false;
  document.querySelector('.library-toolbar').hidden = false;
})();
