'use strict';
(() => {
  const panel = document.getElementById('guest');
  const form = panel.querySelector('form');
  const submit = form.querySelector('button');
  const list = panel.querySelector('.guest-list');
  const more = panel.querySelector('.guest-more');
  const status = panel.querySelector('[role=status]');
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const api = new URL(local ? 'http://127.0.0.1:8787/comments' : panel.dataset.api);
  api.searchParams.set('page', decodeURIComponent(panel.dataset.page));
  const storageKey = id => 'guest-delete:' + api + ':' + id;
  const tokens = new Map();
  let pendingToken, loading = false;

  async function request(method, data, before) {
    const url = new URL(api);
    if (before) url.searchParams.set('before', before);
    const options = { method, credentials: 'omit', signal: AbortSignal.timeout(12000) };
    if (data) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '留言服务暂时不可用');
    return result;
  }

  function showError(error) {
    status.textContent = error.constructor === Error ? error.message : '连接留言服务失败，请稍后重试。';
  }

  function render(item) {
    const row = document.createElement('div');
    row.dataset.id = item.id;
    const meta = document.createElement('div');
    meta.className = 'guest-meta';
    const author = document.createElement('strong');
    author.textContent = item.nickname;
    const time = document.createElement('time');
    const date = new Date(item.created_at);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
    const text = document.createElement('p');
    text.textContent = item.message;
    meta.append(author, time);
    row.append(meta, text);
    let token = tokens.get(item.id);
    try { token ||= localStorage.getItem(storageKey(item.id)); } catch {}
    if (token) {
      const button = document.createElement('button');
      button.textContent = '删除';
      button.onclick = async () => {
        if (!confirm('确定删除这条留言吗？')) return;
        button.disabled = true;
        try {
          await request('DELETE', { id: item.id, token });
          tokens.delete(item.id);
          try { localStorage.removeItem(storageKey(item.id)); } catch {}
          row.remove();
          status.textContent = '留言已删除。';
        } catch (error) {
          showError(error);
          button.disabled = false;
        }
      };
      meta.append(button);
    }
    return row;
  }

  let before;
  async function load() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    status.textContent = '正在加载留言…';
    try {
      const result = await request('GET', null, before);
      for (const item of result.items) {
        if (!list.querySelector('[data-id="' + item.id + '"]')) list.append(render(item));
      }
      before = result.items.at(-1)?.id;
      more.hidden = !result.more;
      more.textContent = '加载更多';
      status.textContent = list.childElementCount ? '' : '还没有留言。';
    } catch (error) {
      showError(error);
      more.textContent = '重新加载';
      more.hidden = false;
    } finally {
      more.disabled = loading = false;
    }
  }
  more.onclick = load;
  form.oninput = () => { pendingToken = null; };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const body = Object.fromEntries(new FormData(form));
    if (!body.message.trim()) {
      status.textContent = '请输入留言内容。';
      form.elements.message.focus();
      return;
    }
    submit.disabled = true;
    form.elements.message.readOnly = form.elements.nickname.readOnly = true;
    status.textContent = '正在发布…';
    try {
      body.token = pendingToken ||= crypto.randomUUID();
      const item = await request('POST', body);
      tokens.set(item.id, body.token);
      status.textContent = '已公开发布，可在当前浏览器删除。';
      try { localStorage.setItem(storageKey(item.id), body.token); } catch {
        status.textContent = '已发布。浏览器未允许保存删除凭据，关闭页面后请联系博主删除。';
      }
      list.querySelector('[data-id="' + item.id + '"]')?.remove();
      list.prepend(render(item));
      form.reset();
      pendingToken = null;
    } catch (error) {
      showError(error);
    } finally {
      form.elements.message.readOnly = form.elements.nickname.readOnly = false;
      submit.disabled = false;
    }
  };
  submit.disabled = false;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: '300px' });
    observer.observe(panel);
  } else load();
})();
