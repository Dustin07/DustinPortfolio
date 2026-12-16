(() => {
  'use strict';
  const year = document.querySelector('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  // Open the timeline before fragment navigation measures its position.
  const experience = document.querySelector('#experience details');
  if (experience) {
    const openExperienceFromHash = () => {
      if (location.hash === '#experience') experience.open = true;
    };
    openExperienceFromHash();
    addEventListener('hashchange', openExperienceFromHash);
    document.querySelectorAll('a[href="#experience"]').forEach(link => {
      link.addEventListener('click', event => {
        if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          experience.open = true;
        }
      });
    });
  }

  // Responsive CSS can hide a focused link or toggle and send focus to body.
  // Move only when that control actually loses its rendered box; ordinary
  // focus changes and leaving the browser keep their native behavior.
  const keepNavigationFocusVisible = (container, toggle, links) => {
    container.addEventListener('focusout', event => {
      if (event.relatedTarget) {
        if (!container.contains(event.relatedTarget)) toggle.setAttribute('aria-expanded', 'false');
        return;
      }
      if (event.target.getClientRects().length) return;
      const visible = toggle.getClientRects().length ? toggle : links.querySelector('a');
      if (visible?.getClientRects().length) visible.focus({preventScroll:true});
    });
  };

  // Store only project-view preferences in this tab, never visitor analytics.
  const storageKey = 'dustin-portfolio-library';
  const focusNames = new Map([
    ['All','All Focus Areas'], ['additive','Additive Manufacturing'],
    ['design','Design & Tooling'], ['analysis','Simulation & Analysis'],
    ['testing','Testing & Inspection'], ['software','Software & Automation'],
  ]);
  const remember = value => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); } catch (_) { /* Storage is optional. */ }
  };
  const recalled = () => {
    try {
      const value = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const seen = new Set();
      const matches = (Array.isArray(value.matches) ? value.matches : []).slice(0,24).filter(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item) ||
            typeof item.href !== 'string' || item.href.length > 160 || !/^projects\/[a-z0-9-]+\.html$/.test(item.href) ||
            typeof item.title !== 'string' || !item.title.trim() || seen.has(item.href)) return false;
        seen.add(item.href); return true;
      }).map(item => ({href:item.href, title:item.title.trim().slice(0,160)}));
      return {category:typeof value.category === 'string' ? value.category : 'All', focus:focusNames.has(value.focus) ? value.focus : 'All', query:typeof value.query === 'string' ? value.query.slice(0,120) : '', matches};
    } catch (_) { return null; }
  };
  const cards = [...document.querySelectorAll('.project-card')];
  const buttons = [...document.querySelectorAll('.filter')];
  const search = document.querySelector('#project-search');
  const focusSelect = document.querySelector('#project-focus');
  if (cards.length && search) {
    const library = document.querySelector('#project-library');
    // Initial filter restoration must settle before native fragment positioning.
    // Keep later user-triggered disclosure transitions available.
    if (library) {
      library.classList.add('is-initial-view');
      requestAnimationFrame(() => requestAnimationFrame(() => library.classList.remove('is-initial-view')));
    }
    document.querySelector('.project-toolbar').hidden = false;
    document.querySelector('.filters').hidden = false;
    const count = document.querySelector('#project-count');
    const empty = document.querySelector('#project-empty');
    const emptyMessage = document.querySelector('#project-empty-message');
    const expandSearch = document.querySelector('#project-expand-search');
    const showAll = document.querySelector('#project-show-all');
    const reset = document.querySelector('#project-reset');
    const categories = buttons.map(button => button.dataset.filter);
    const params = new URLSearchParams(location.search);
    const previous = location.hash === '#work' ? recalled() : null;
    // Returning from a case study restores access to the full library.
    if (library && (previous || location.hash === '#project-library')) library.open = true;
    const categoryFromURL = params.get('category');
    const hasViewParams = ['category','q','focus'].some(key => params.has(key));
    let category = categories.includes(categoryFromURL) ? categoryFromURL :
      (!hasViewParams && categories.includes(previous?.category) ? previous.category : 'All');
    let focus = focusNames.has(params.get('focus')) ? params.get('focus') :
      (!hasViewParams && focusNames.has(previous?.focus) ? previous.focus : 'All');
    if (focusSelect) focusSelect.value = focus;
    search.value = (params.get('q') ?? (!hasViewParams ? previous?.query : '') ?? '').slice(0, 120);
    const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/\bc\+\+/g,' cplusplus ').replace(/\bc#/g,' csharp ').replace(/\bgd\s*&\s*t\b/g,' gdt ')
      .replace(/\b3[\s\-‐‑‒–—−]+d\b/g,'3d')
      .replace(/\bu[\s\-‐‑‒–—−]+(?:of[\s\-‐‑‒–—−]+)?m\b|\bumich\b/g,' michigan ')
      .replace(/[^\p{L}\p{N}]+/gu,' ');
    // Engineering acronyms should not match incidental substrings (CAM/camera,
    // AI/tail). Longer descriptive terms retain flexible substring matching.
    const acronyms = new Set(['ai','fea','cad','cam','nx','tpu','fdm','sla','cmm','gdt','rag','llm','cea','gpu','dfm','dfa','3d','cplusplus','csharp']);
    // Preserve boundaries between DOM text nodes. Minified HTML can otherwise
    // turn the final tool label into "FEAView Project" and hide exact matches.
    const nodeText = node => node.nodeType === 3 ? node.textContent : node.childNodes?.length ?
      [...node.childNodes].map(nodeText).join(' ') : (node.textContent || '');
    const searchable = cards.map(card => {
      const text = normalize(nodeText(card) + ' ' + (card.dataset.keywords || ''));
      return {text, tokens:new Set(text.split(/\s+/).filter(Boolean))};
    });
    const resultLinks = cards.map(card => {
      const link = card.querySelector?.('h3 a');
      return link ? {href:link.getAttribute('href'), title:link.textContent.trim()} : null;
    });
    const apply = (syncURL = true, historyMode = 'replace', anchorLibrary = false) => {
      document.dispatchEvent?.(new Event('portfolio:before-filter'));
      const entered = search.value.trim().slice(0, 120);
      const words = normalize(entered).split(/\s+/).filter(Boolean);
      const query = words.length ? entered : '';
      if (library && (category !== 'All' || focus !== 'All' || query)) library.open = true;
      let visible = 0, matchesAcrossCategories = 0;
      const matchingProjects = [];
      cards.forEach((card, index) => {
        const matches = words.every(word => acronyms.has(word) || word.length <= 2 ? searchable[index].tokens.has(word) : searchable[index].text.includes(word));
        if (matches) matchesAcrossCategories++;
        const focusMatches = focus === 'All' || (card.dataset.focus || '').split(/\s+/).includes(focus);
        card.hidden = (category !== 'All' && card.dataset.category !== category &&
          !(category === 'Academic' && ['Michigan','OregonState'].includes(card.dataset.category))) || !focusMatches || !matches;
        if (!card.hidden) { visible++; if (resultLinks[index]) matchingProjects.push(resultLinks[index]); }
      });
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
      const countLabel = `${visible} ${visible === 1 ? 'Project' : 'Projects'}`;
      if (count.textContent !== countLabel) count.textContent = countLabel;
      empty.hidden = visible > 0;
      if (!visible && emptyMessage) {
        const categoryLabel = buttons.find(button => button.dataset.filter === category)?.textContent.trim();
        emptyMessage.textContent = `No matching projects${query ? ` for “${query}”` : ''}${category !== 'All' ? ` in ${categoryLabel}` : ''}${focus !== 'All' ? ` with ${focusNames.get(focus)} focus` : ''}. Try another keyword or clear the filters.`;
      }
      if (expandSearch) {
        expandSearch.hidden = visible > 0 || (category === 'All' && focus === 'All') || !query || !matchesAcrossCategories;
        expandSearch.textContent = `Search All Projects (${matchesAcrossCategories} ${matchesAcrossCategories === 1 ? 'Match' : 'Matches'})`;
      }
      if (showAll) showAll.hidden = visible > 0 || Boolean(expandSearch && !expandSearch.hidden);
      reset.hidden = category === 'All' && focus === 'All' && !query;
      remember({ category, focus, query, ...(category !== 'All' || focus !== 'All' || query ? {matches:matchingProjects} : {}) });
      if (syncURL) {
        const url = new URL(location.href);
        if (category === 'All') url.searchParams.delete('category'); else url.searchParams.set('category', category);
        if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
        if (focus === 'All') url.searchParams.delete('focus'); else url.searchParams.set('focus', focus);
        if (anchorLibrary) url.hash = 'project-library';
        if (url.href !== location.href) {
          if (historyMode === 'push') history.pushState(null, '', url);
          else history.replaceState(null, '', url);
        }
      }
      document.dispatchEvent?.(new Event('portfolio:filtered'));
    };
    buttons.forEach(button => button.addEventListener('click', () => { category = button.dataset.filter; apply(true, 'push', true); }));
    focusSelect?.addEventListener('change', () => {
      focus = focusNames.has(focusSelect.value) ? focusSelect.value : 'All';
      apply(true, 'push', true);
    });
    // The small local library is cheap to filter immediately. This also keeps a
    // typed query safe when a visitor opens a project before a timer would fire.
    search.addEventListener('input', () => apply(true, 'replace', true));
    search.addEventListener('search', () => apply(true, 'replace', true));
    search.addEventListener('keydown', event => {
      if (event.key === 'Escape') { search.value = ''; apply(true, 'replace', true); }
    });
    const clearFilters = () => {
      category = 'All'; focus = 'All'; if (focusSelect) focusSelect.value = focus;
      search.value = ''; apply(true, 'push', true); search.focus();
    };
    reset.addEventListener('click', clearFilters);
    showAll?.addEventListener('click', clearFilters);
    expandSearch?.addEventListener('click', () => {
      category = 'All'; focus = 'All'; if (focusSelect) focusSelect.value = focus;
      apply(true, 'push', true); search.focus();
    });
    addEventListener('popstate', () => {
      const restored = new URLSearchParams(location.search);
      category = categories.includes(restored.get('category')) ? restored.get('category') : 'All';
      focus = focusNames.has(restored.get('focus')) ? restored.get('focus') : 'All';
      if (focusSelect) focusSelect.value = focus;
      search.value = (restored.get('q') || '').slice(0, 120);
      apply(false);
    });
    addEventListener('pageshow', () => apply(false));
    // Older filtered links may name the whole work section or omit a fragment.
    // Position once after navigation clearance is ready; keep explicit links to
    // other sections, later history restoration, and typing under native control.
    const initialResults = (category !== 'All' || focus !== 'All' || Boolean(search.value.trim())) &&
      (!location.hash || location.hash === '#work');
    apply(true, 'replace', initialResults);
    if (initialResults && library) requestAnimationFrame(() => {
      if (location.hash === '#project-library') library.scrollIntoView({block:'start', behavior:'instant'});
    });
  }

  // Case-study return links name the saved view explicitly, so the library
  // opens at its results rather than above the unrelated featured cards.
  if (!cards.length && (document.querySelector('.case-content') || document.querySelector('[data-print-case]'))) {
    const saved = recalled();
    const current = 'projects/' + location.pathname.split('/').pop();
    // Preserve the filtered return only while the case belongs to that view.
    // Browsing into a related case outside the view returns to the full library.
    const previous = saved?.matches.some(item => item.href === current) ? saved : null;
    const params = new URLSearchParams();
    const categories = ['All', 'NASA', 'Academic', 'Michigan', 'OregonState', 'Boeing', 'PCC'];
    if (previous && categories.includes(previous.category) && previous.category !== 'All') {
      params.set('category', previous.category);
    }
    if (previous?.focus !== 'All' && focusNames.has(previous?.focus)) params.set('focus', previous.focus);
    if (previous?.query.trim()) params.set('q', previous.query.trim());
    const query = params.toString();
    document.querySelectorAll('.back, .case-bottom a[href="../work.html#project-library"]').forEach(link => {
      link.setAttribute('href', '../work.html' + (query ? '?' + query : '') + '#project-library');
    });
    const selection = previous?.matches || [];
    if (previous && categories.includes(previous.category) &&
        (previous.category !== 'All' || previous.focus !== 'All' || previous.query.trim()) && selection.length > 1) {
      const index = selection.findIndex(item => item.href === current);
      const next = document.querySelector('.case-bottom a[aria-label^="Next Project:"]');
      if (index !== -1 && next) {
        const result = selection[(index + 1) % selection.length];
        const href = result.href.slice('projects/'.length);
        next.setAttribute('href', href);
        next.hidden = [...document.querySelectorAll('.related-card')].some(link => link.getAttribute('href') === href);
        next.setAttribute('aria-label', 'Next Matching Project: ' + result.title);
        next.textContent = 'Next Result: ' + result.title + ' →';
      }
    }
  }

  const toc = document.querySelector('.case-toc');
  if (toc) {
    const links = document.createElement('div');
    links.className = 'toc-links';
    links.id = 'project-sections';
    toc.querySelectorAll('a').forEach(link => links.append(link));
    const heading = toc.querySelector('strong');
    const toggle = document.createElement('button');
    toggle.className = 'toc-toggle';
    toggle.type = 'button';
    toggle.textContent = 'Inside This Project';
    toggle.setAttribute('aria-label', 'Inside This Project');
    toggle.setAttribute('aria-controls', links.id);
    toggle.setAttribute('aria-expanded', 'false');
    toc.insertBefore(toggle, heading);
    toc.append(links);
    toc.classList.add('enhanced');
    keepNavigationFocusVisible(toc, toggle, links);
    toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')));
    toc.addEventListener('keydown', event => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        toggle.setAttribute('aria-expanded', 'false'); toggle.focus();
      }
    });
    links.addEventListener('click', event => {
      if (event.target.closest('a')) toggle.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('pointerdown', event => {
      if (innerWidth <= 1000 && toggle.getAttribute('aria-expanded') === 'true' && !toc.contains(event.target)) {
        toggle.setAttribute('aria-expanded', 'false');
        if (links.contains(document.activeElement)) toggle.focus({preventScroll:true});
      }
    });
  }
  if (toc || document.querySelector('[data-print-case]')) {
    const print = document.createElement('button');
    print.type = 'button';
    print.className = 'print-project';
    print.textContent = 'Print / Save Case Study';
    print.addEventListener('click', () => window.print());
    document.querySelector('.case-bottom')?.append(print);
  }

  const header = document.querySelector('.topbar');
  function openLinkedDisclosure(target) {
    const parent = target?.parentElement;
    if (target?.tagName === 'DETAILS') target.open = true;
    if (target?.tagName === 'SUMMARY' && parent?.tagName === 'DETAILS') parent.open = true;
  }
  if (toc && location.hash) openLinkedDisclosure(document.getElementById(location.hash.slice(1)));
  document.querySelectorAll('a[href^="#"]').forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (target) {
      // Open native disclosures before navigating to their contents.
      openLinkedDisclosure(target);
      // Keep native disclosures and other naturally tabbable destinations in the Tab order.
      if (target.tagName !== 'SUMMARY' && !(target.tabIndex >= 0)) target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
  }));
  const nav = header?.querySelector('.nav');
  const navigation = nav?.querySelector('.navlinks');
  if (navigation) {
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'menu-toggle';
    menu.textContent = 'Menu';
    menu.setAttribute('aria-label', 'Main Menu');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-controls', 'primary-links');
    navigation.id = 'primary-links';
    nav.insertBefore(menu, navigation);
    nav.classList.add('nav-enhanced');
    keepNavigationFocusVisible(nav, menu, navigation);
    menu.addEventListener('click', () => {
      menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
      clearance();
    });
    navigation.addEventListener('click', event => {
      if (event.target.closest('a')) { menu.setAttribute('aria-expanded', 'false'); clearance(); }
    });
    nav.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        menu.setAttribute('aria-expanded', 'false'); menu.focus(); clearance();
      }
    });
    const clearance = () => {
      if (innerWidth <= 760 && menu.getAttribute('aria-expanded') === 'true') {
        const room = Math.max(44, Math.floor(innerHeight - navigation.getBoundingClientRect().top - 24));
        document.documentElement.style.setProperty('--nav-menu-room', `${room}px`);
      }
      const height = header.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--nav-clearance', `${Math.ceil(height) + (innerWidth <= 760 ? 8 : 12) + 24}px`);
    };
    document.addEventListener('pointerdown', event => {
      if (innerWidth <= 760 && menu.getAttribute('aria-expanded') === 'true' && !nav.contains(event.target)) {
        menu.setAttribute('aria-expanded', 'false');
        if (navigation.contains(document.activeElement)) menu.focus({preventScroll:true});
        clearance();
      }
    });
    if ('ResizeObserver' in window) new ResizeObserver(clearance).observe(header);
    addEventListener('resize', clearance, {passive:true});
    clearance();
  }
  const hasStickyContents = () => toc && innerWidth <= 1000 && innerHeight > 440; // Match the compact contents CSS.
  if (toc) {
    let previouslySticky = hasStickyContents();
    addEventListener('resize', () => {
      const currentlySticky = hasStickyContents();
      if (currentlySticky && !previouslySticky) requestAnimationFrame(() => {
        const target = document.getElementById(location.hash.slice(1));
        if (!target?.closest('.case-content')) return;
        const bounds = target.getBoundingClientRect();
        const contentsBounds = toc.getBoundingClientRect();
        const headerBottom = header?.getBoundingClientRect().bottom || 0;
        if (bounds.top >= headerBottom && bounds.top < contentsBounds.bottom && bounds.bottom > contentsBounds.top) {
          target.scrollIntoView({block:'start', behavior:'instant'});
        }
      });
      previouslySticky = currentlySticky;
    }, {passive:true});
  }
  const sectionLinks = toc ? [...toc.querySelectorAll('a[href^="#"]')] :
    [...document.querySelectorAll('.navlinks a[href^="#"]')];
  const sections = sectionLinks.map(link => ({ link, section: document.getElementById(link.hash.slice(1)) })).filter(item => item.section);
  if (sections.length) {
    let scheduled = false;
    const highlight = () => {
      scheduled = false;
      // Compact contents stay in page flow when vertical space is very limited.
      const contentsClearance = hasStickyContents() ? 80 : 0;
      const offset = (header?.getBoundingClientRect().bottom || 80) + 32 + contentsClearance;
      let current = null;
      sections.forEach(item => { if (item.section.getBoundingClientRect().top <= offset) current = item; });
      const pageHeight = document.documentElement.scrollHeight;
      if (pageHeight <= innerHeight + 4) {
        // A short page can be fully visible at the top. Don't highlight its footer
        // unless the visitor followed that fragment.
        current = sections.find(item => item.link.hash === location.hash) ?? current ?? sections[0];
      } else if (scrollY > 4 && scrollY + innerHeight >= pageHeight - 4) {
        current = sections.at(-1);
      }
      if (toc && !current) current = sections[0];
      sections.forEach(item => {
        if (item === current) item.link.setAttribute('aria-current', 'location');
        else item.link.removeAttribute('aria-current');
      });
    };
    const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(highlight); } };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule, { passive: true });
    addEventListener('hashchange', schedule);
    highlight();
  }
  // Explain horizontal scrolling only where the table actually overflows.
  document.querySelectorAll('.table-wrap').forEach((wrap, index) => {
    const table = wrap.querySelector('table');
    if (!table) return;
    const hint = document.createElement('p');
    hint.className = 'table-scroll-hint';
    hint.id = 'table-scroll-hint-' + (index + 1);
    hint.textContent = 'Scroll horizontally to see all columns.';
    hint.hidden = true;
    wrap.before(hint);
    const existingDescription = wrap.getAttribute('aria-describedby');
    const update = () => {
      const overflow = wrap.scrollWidth > wrap.clientWidth + 1;
      hint.hidden = !overflow;
      // A keyboard stop is useful for panning, but not for a table that fits.
      // Changing tabindex does not move focus during a viewport resize.
      wrap.tabIndex = overflow ? 0 : -1;
      if (overflow) wrap.setAttribute('aria-describedby', [existingDescription, hint.id].filter(Boolean).join(' '));
      else if (existingDescription) wrap.setAttribute('aria-describedby', existingDescription);
      else wrap.removeAttribute('aria-describedby');
    };
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(update);
      observer.observe(wrap);
      observer.observe(table);
    } else addEventListener('resize', update, {passive:true});
    update();
  });

})();
