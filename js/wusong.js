'use strict';
(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  const mode = $('#mode');
  const isDark = () => root.dataset.theme === 'dark';
  const commentTheme = () => isDark() ? 'github-dark' : 'github-light';

  function updateTheme() {
    root.dataset.theme = preferred || (systemDark.matches ? 'dark' : 'light');
    mode.title = isDark() ? '切换到浅色模式' : '切换到深色模式';
    mode.setAttribute('aria-label', mode.title);
    $('#comments iframe')?.contentWindow?.postMessage({
      type: 'set-theme', theme: commentTheme()
    }, 'https://utteranc.es');
  }
  mode.addEventListener('click', () => {
    preferred = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('wusong-theme', preferred); } catch {}
    updateTheme();
  });
  systemDark.addEventListener('change', updateTheme);
  window.addEventListener('storage', event => {
    if (event.key === 'wusong-theme') {
      preferred = event.newValue;
      updateTheme();
    }
  });
  updateTheme();

  for (const button of all('.contacts button')) {
    const value = button.closest('li').querySelector('strong');
    let timer;
    button.hidden = false;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value.textContent);
        button.textContent = '已复制';
      } catch {
        getSelection().selectAllChildren(value);
        button.textContent = '请手动复制';
      }
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = '复制'; }, 2000);
    };
  }

  // 不蒜子原脚本使用协议相对地址。在本地 HTTP 预览时也使用 HTTPS，
  // 保留完整的页面路径，以便沿用原来的文章统计。
  if ($('#busuanzi_value_site_pv')) {
    if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      all('[id^="busuanzi_container_"]').forEach(el => {
        el.title = '本地预览统计，正式站点按域名单独计数';
        el.prepend('本地');
      });
    }
    const counter = document.createElement('script');
    const callback = 'BusuanziCallback_' + Date.now();
    counter.referrerPolicy = 'no-referrer-when-downgrade';
    counter.src = 'https://busuanzi.ibruce.info/busuanzi?jsonpCallback=' + callback;
    window[callback] = data => {
      for (const key of ['site_uv', 'site_pv', 'page_pv']) {
        const node = $('#busuanzi_value_' + key);
        if (node && /^\d+$/.test(data[key])) node.textContent = data[key];
      }
    };
    counter.onload = counter.onerror = () => {
      delete window[callback];
      counter.remove();
    };
    document.head.append(counter);
  }

  const comments = $('.utterances-container');
  function loadGitHub() {
    if (!comments || comments.dataset.loaded) return;
    comments.dataset.loaded = 'true';
    const script = document.createElement('script');
    script.src = 'https://utteranc.es/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('repo', comments.dataset.repo);
    script.setAttribute('issue-term', comments.dataset.issueTerm);
    script.setAttribute('theme', commentTheme());
    if (comments.dataset.label) script.setAttribute('label', comments.dataset.label);
    const status = comments.querySelector('.comment-status');
    function offline() {
      status.textContent = '评论加载失败，';
      const link = document.createElement('a');
      link.href = 'https://github.com/' + comments.dataset.repo + '/issues?q=' +
        encodeURIComponent('in:title ' + decodeURI(location.pathname));
      link.textContent = '前往 GitHub 查看讨论 ↗';
      status.replaceChildren(status.textContent, link);
    }
    script.onerror = offline;
    script.onload = () => {
      status.hidden = true;
      comments.querySelector('iframe')?.addEventListener('load', updateTheme);
    };
    comments.append(script);
  }
  const modes = all('.comment-modes button');
  for (const button of modes) {
    button.onclick = () => {
      for (const mode of modes) {
        const active = mode === button;
        mode.setAttribute('aria-pressed', String(active));
        document.getElementById(mode.getAttribute('aria-controls')).hidden = !active;
      }
      if (!comments.hidden) loadGitHub();
    };
  }
  if (comments && !comments.hidden) loadGitHub();
  if (new URLSearchParams(location.search).has('utterances')) modes[1]?.click();

  const menu = $('#menu'), toggle = $('#menu-toggle');
  function showMenu(open) {
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => showMenu(!menu.classList.contains('open'));
  document.addEventListener('click', e => {
    if (!toggle.contains(e.target)) showMenu(false);
  });

  // 懒加载 Hexo 生成的全文索引，结果用纯文本插入。
  const search = $('#search'), input = search.querySelector('input');
  const results = $('.results');
  let entries;
  function filter() {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    results.replaceChildren();
    if (!words.length) {
      results.textContent = '输入关键词查找笔记';
      return;
    }
    for (const entry of entries) {
      if (!words.every(w => entry.index.includes(w))) continue;
      const a = document.createElement('a'), title = document.createElement('strong');
      const p = document.createElement('p');
      a.href = entry.url;
      title.textContent = entry.title;
      const start = Math.max(0, entry.text.toLowerCase().indexOf(words[0]) - 30);
      p.textContent = (start ? '…' : '') + entry.text.slice(start, start+95) + (entry.text.length>start+95 ? '…' : '');
      a.append(title,p);
      results.append(a);
    }
    if (!results.childElementCount) results.textContent = '没有找到匹配的笔记';
    results.scrollTop = 0;
  }
  async function openSearch() {
    showMenu(false);
    search.showModal();
    input.focus();
    if (!entries) {
      results.textContent = '正在读取索引…';
      try {
        const response = await fetch(search.dataset.index);
        if (!response.ok) throw Error();
        const xml = new DOMParser().parseFromString(await response.text(),'application/xml');
        if (xml.querySelector('parsererror')) throw Error();
        entries = [...xml.querySelectorAll('entry')].map(node => {
          const read = tag => node.querySelector(tag)?.textContent || '';
          return { title:read('title'), url:read('url'), text:read('content').replace(/\s+/g,' '),
            index:node.textContent.toLowerCase() };
        }).reverse();
      } catch {
        results.textContent = '搜索索引暂时无法读取，请关闭后重试。';
        return;
      }
    }
    filter();
  }
  $('#search-open').onclick = openSearch;
  input.oninput = () => { if (entries) filter(); };
  all('dialog').forEach(dialog => {
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  });

  // 原标题 ID 不变，保留外部书签和目录链接。
  const numeral = /^[一二三四五六七八九十]+、/;
  let chapter = 0;
  for (const h of all('.body h1')) {
    const text = h.firstChild;
    if (text?.nodeType !== Node.TEXT_NODE || !numeral.test(text.data)) continue;
    text.data = text.data.replace(numeral,'');
    const n = document.createElement('span');
    n.className = 'chapter';
    n.textContent = String(++chapter).padStart(2,'0');
    h.prepend(n);
  }
  all('.toc-text').forEach(t => { t.textContent = t.textContent.replace(numeral,''); });
  const outline = all('aside .toc-link').map(a => ({
    a, heading: document.getElementById(decodeURIComponent(a.hash.slice(1)))
  })).filter(item => item.heading);
  const progress = $('.progress'), back = $('.to-top');
  let current;
  function onScroll() {
    const range = root.scrollHeight - innerHeight;
    progress.style.transform = 'scaleX(' + (range > 0 ? Math.min(1, scrollY / range) : 0) + ')';
    back.hidden = scrollY < 500;
    if (!outline.length || !$('aside').offsetWidth) return;
    let next = outline[0].a;
    for (const {a,heading} of outline) {
      if (heading.getBoundingClientRect().top > 110) break;
      next = a;
    }
    if (next === current) return;
    current?.classList.remove('on');
    next.classList.add('on');
    current = next;
    const sidebar = $('aside');
    const pos = next.getBoundingClientRect().top - sidebar.getBoundingClientRect().top;
    if (pos < 0 || pos > sidebar.clientHeight - 36) sidebar.scrollTop += pos - sidebar.clientHeight/2;
  }
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll);
  window.addEventListener('load',onScroll);
  onScroll();

  for (const figure of all('.body figure.highlight')) {
    const code = figure.querySelector('.code pre');
    if (!code) continue;
    const copy = document.createElement('button');
    copy.className = 'copy';
    copy.textContent = '复制';
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.innerText);
        copy.textContent = '已复制';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = '已选中，请复制';
      }
      setTimeout(() => { copy.textContent='复制'; },1800);
    };
    figure.prepend(copy);
  }

  const viewer = $('#viewer'), images = all('.body img').filter(img => !img.closest('a'));
  let active = 0;
  function showImage(index) {
    active = (index + images.length) % images.length;
    const preview = viewer.querySelector('img');
    preview.src = images[active].src;
    preview.alt = images[active].alt;
    if (!viewer.open) viewer.showModal();
  }
  images.forEach((img,i) => {
    img.tabIndex=0;
    img.setAttribute('role','button');
    img.onclick = () => showImage(i);
    img.onkeydown = e => { if (e.key==='Enter') showImage(i); };
  });
  all('#viewer [data-step]').forEach(b => {
    b.hidden = images.length<2;
    b.onclick = () => showImage(active+Number(b.dataset.step));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') showMenu(false);
    if (viewer.open) {
      if (e.key === 'ArrowRight') showImage(active+1);
      if (e.key === 'ArrowLeft') showImage(active-1);
    } else if (e.key === '/' && !search.open && !e.ctrlKey && !e.metaKey &&
               !e.target.closest('input,textarea,[contenteditable]')) {
      e.preventDefault();
      openSearch();
    }
  });
})();

