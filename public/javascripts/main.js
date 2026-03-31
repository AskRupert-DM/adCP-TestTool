(function(){
  function qs(sel, root){ return (root||document).querySelector(sel); }
  function qsa(sel, root){ return Array.from((root||document).querySelectorAll(sel)); }

  // Busy overlay controller with ref counting (safe for parallel requests)
  let busyCount = 0;
  const overlay = () => qs('#loading-overlay');
  function showBusy(){
    busyCount++;
    const o = overlay();
    if (o) o.classList.add('is-visible');
  }
  function hideBusy(){
    busyCount = Math.max(0, busyCount - 1);
    if (busyCount === 0){
      const o = overlay();
      if (o) o.classList.remove('is-visible');
    }
  }

  function disableForm(form, disabled){
    // Disable all submit buttons and inputs to prevent double submits
    qsa('button, input, select, textarea', form).forEach(el => {
      if (disabled) {
        if (!el.hasAttribute('data-prev-disabled')) {
          if (el.disabled) el.setAttribute('data-prev-disabled', '1');
        }
        el.disabled = true;
      } else {
        // Only re-enable elements that were not previously disabled
        if (!el.hasAttribute('data-prev-disabled')) el.disabled = false;
        el.removeAttribute('data-prev-disabled');
      }
    });
  }

  function syncPncEditors(form){
    // If there is a visible #pnc-text editor, copy its value into hidden textarea[name="pnc"] before submit
    const visible = qs('#pnc-text', form) || qs('#pnc-text');
    const hidden = qs('textarea[name="pnc"]', form) || qs('#pnc', form);
    if (visible && hidden) {
      hidden.value = visible.value;
    }
  }

  function toQueryFromForm(form){
    const params = new URLSearchParams();
    const init = qs('input[name="init"]', form);
    if (init && init.checked) params.set('init', '1'); else params.set('init', '0');
    // Initialization type switch: default to scope3 if switch is absent or checked
    const initTypeSwitch = qs('input[name="init_type_switch"]', form) || qs('#init-type-switch', form);
    if (initTypeSwitch) {
      params.set('init_type', initTypeSwitch.checked ? 'scope3' : 'standard');
    }
    // Ensure pnc hidden field is synced from visible editor
    syncPncEditors(form);
    const pnc = qs('textarea[name="pnc"]', form) || qs('#pnc', form);
    // Only include PNC if the page provides an include checkbox and it is checked.
    // If no checkbox exists (older pages), preserve previous behavior and include when present.
    const includePncEl = qs('#include-pnc', form) || qs('#include-pnc');
    const shouldIncludePnc = includePncEl ? !!includePncEl.checked : true;
    if (shouldIncludePnc && pnc && pnc.value && pnc.value.trim()) {
      params.set('pnc', pnc.value.trim());
    }

    // Optional overrides:
    // 1) Specific get_products fields: brand_manifest (JSON), brief (string), filters (JSON)
    const bmEl = qs('textarea[name="brand_manifest"]', form) || qs('#brand-manifest-text');
    const briefEl = qs('textarea[name="brief"]', form) || qs('#brief-text');
    const filtersEl = qs('textarea[name="filters"]', form) || qs('#filters-text');
    if (bmEl && bmEl.value && bmEl.value.trim()) params.set('brand_manifest', bmEl.value.trim());
    if (briefEl && typeof briefEl.value === 'string' && briefEl.value.trim()) params.set('brief', briefEl.value.trim());
    if (filtersEl && filtersEl.value && filtersEl.value.trim()) params.set('filters', filtersEl.value.trim());

    // 2) Generic payload/headers editors (JSON) — kept for compatibility on other pages
    const payloadEl = qs('textarea[name="payload"]', form) || qs('#payload-text');
    const headersEl = qs('textarea[name="headers"]', form) || qs('#headers-text');
    if (payloadEl && payloadEl.value && payloadEl.value.trim()) params.set('payload', payloadEl.value.trim());
    if (headersEl && headersEl.value && headersEl.value.trim()) params.set('headers', headersEl.value.trim());

    const url = qs('input[name="url"]', form);
    if (url && url.value) params.set('url', url.value.trim());
    console.log('params', params.toString());
    return params.toString();
  }

  // ----- Poll URL helpers -----
  function utf8ToB64(str){
    try { return btoa(unescape(encodeURIComponent(str))); } catch (_) {
      try { return btoa(str); } catch (_) { return ''; }
    }
  }
  function b64ToUtf8(b64){
    try { return decodeURIComponent(escape(atob(b64))); } catch (e) {
      try { return atob(b64); } catch (_) { return b64; }
    }
  }
  function findPollUrl(obj){
    const seen = new Set();
    function walk(x){
      if (!x || typeof x !== 'object') return null;
      if (seen.has(x)) return null;
      seen.add(x);
      for (const [k, v] of Object.entries(x)){
        if (k === 'poll_url' && typeof v === 'string' && v) return v;
        if (v && typeof v === 'object'){
          const found = walk(v);
          if (found) return found;
        }
      }
      return null;
    }
    return walk(obj);
  }
  function renderPollCta(pollUrl){
    const cta = qs('#poll-cta');
    if (!cta) return;
    const b64 = utf8ToB64(pollUrl);
    if (!b64) return;
    // Resolve the correct base path for /poll from the nav link, fallback to '/poll'
    const navPollLink = document.querySelector('a.nav-link[href*="poll"]');
    const baseHref = navPollLink && navPollLink.href ? navPollLink.href : '/poll';
    const href = `${baseHref}?url=${encodeURIComponent(b64)}`;
    cta.innerHTML = `
      <div class="alert alert-warning border-2 display-block" role="alert">
        <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div>
            <h4 class="alert-heading mb-2">Polling required</h4>
            <p class="mb-2">The server returned a <strong>poll_url</strong>. Click the button to continue the flow.</p>
            <code class="d-block p-2 bg-light border rounded small text-break">${pollUrl}</code>
          </div>
          <div class="text-nowrap">
            <a class="btn btn-lg btn-primary" href="${href}">Poll now →</a>
          </div>
        </div>
      </div>
    `;
  }

  // ----- Trace rendering (Bootstrap cards) -----
  function clearTrace(){
    const list = qs('#trace-list');
    if (list) list.innerHTML = '';
  }
  function prettyJson(val){
    try { return JSON.stringify(val, null, 2); } catch { return String(val); }
  }

  // Extract a single JSON-RPC object from various body shapes (object, {events, raw}, or string)
  function isJsonRpcObject(obj){
    return obj && typeof obj === 'object' && (obj.jsonrpc === '2.0' || Object.prototype.hasOwnProperty.call(obj, 'jsonrpc'));
  }

  function extractJsonRpcBody(body){
    console.log('extractJsonRpcBody body has keys:', Object.keys(body), typeof(body));
    // Case 1: body is already a JSON-RPC object
    console.log('extractJsonRpcBody body is:', body);
    if (isJsonRpcObject(body)) return body;

    // Case 2: body is the parsed SSE aggregate: { events: [...], raw: "..." }
    if (body && typeof body === 'object' && Array.isArray(body.events)){
      // Prefer the last JSON-RPC looking event
      for (let i = body.events.length - 1; i >= 0; i--){
        const ev = body.events[i];
        if (isJsonRpcObject(ev)) return ev;
        // Some servers may omit jsonrpc but still return { id, result|error }
        if (ev && typeof ev === 'object' && ('id' in ev) && ('result' in ev || 'error' in ev)){
          return Object.assign({ jsonrpc: '2.0' }, ev);
        }
      }
      // Fallback: try to parse the raw stream if it's a single JSON object
      if (typeof body.raw === 'string' && body.raw.trim()){
        try {
          const maybe = JSON.parse(body.raw);
          if (isJsonRpcObject(maybe)) return maybe;
        } catch(_){}
      }
      return null;
    }

    // Case 3: body is a string — try to parse
    if (typeof body === 'string'){
      console.log('extractJsonRpcBody body is string:', body);
      try {
        const parsed = JSON.parse(body);
        if (isJsonRpcObject(parsed)) return parsed;
      } catch(_){}
      return null;
    }

    // Unknown shape
    return null;
  }

  function createCard(title, preContent){
    const card = document.createElement('div');
    card.className = 'card mb-3';
    const body = document.createElement('div');
    body.className = 'card-body';
    const h5 = document.createElement('h5');
    h5.className = 'card-title';
    h5.textContent = title;
    const pre = document.createElement('pre');
    pre.className = 'mb-0';
    pre.textContent = preContent == null ? '' : String(preContent);
    body.appendChild(h5);
    body.appendChild(pre);
    card.appendChild(body);
    return card;
  }
  function renderTrace(trace){
    const list = qs('#trace-list');
    if (!list || !Array.isArray(trace) || trace.length === 0) return;
    list.innerHTML = '';
    trace.forEach((entry, idx) => {
      const step = entry.step || `step-${idx+1}`;
      const status = entry?.response?.status;
      const reqT = entry.request_time || '';
      const resT = entry.response_time || '';

      // Card wrapper per step
      const wrapper = document.createElement('div');
      wrapper.className = 'card border-primary mb-4';

      const header = document.createElement('div');
      header.className = 'card-header d-flex justify-content-between align-items-center';
      const title = document.createElement('div');
      title.innerHTML = `<strong>${step}</strong>`;
      const meta = document.createElement('div');
      meta.innerHTML = `HTTP <span class="badge bg-${status && status < 400 ? 'success' : 'danger'}">${status ?? '?'}</span>` + (reqT ? ` <small class="text-muted ms-2">${reqT}</small>` : '');
      header.appendChild(title);
      header.appendChild(meta);

      const body = document.createElement('div');
      body.className = 'card-body';

      // Row: Request info
      const reqUrlCard = createCard('Request URL', entry?.request?.url);
      const reqHeadersCard = createCard('Request Headers', prettyJson(entry?.request?.headers));
      const reqBodyCard = createCard('Request Body', prettyJson(entry?.request?.body));

      // Row: Response info
      const resStatusCard = createCard('Response Status', String(entry?.response?.status ?? ''));
      const resHeadersCard = createCard('Response Headers', prettyJson(entry?.response?.headers));
      const resBody = entry?.response?.body;
      const rpcOnly = extractJsonRpcBody(resBody);
      const resBodyCard = createCard('Response Body', rpcOnly ? prettyJson(rpcOnly) : (resBody ? prettyJson(resBody) : ''));
      const resTimeCard = createCard('Response Time', resT);

      body.appendChild(reqUrlCard);
      body.appendChild(reqHeadersCard);
      body.appendChild(reqBodyCard);
      body.appendChild(resStatusCard);
      body.appendChild(resHeadersCard);
      body.appendChild(resBodyCard);
      body.appendChild(resTimeCard);

      wrapper.appendChild(header);
      wrapper.appendChild(body);
      list.appendChild(wrapper);
    });
  }

  function setStatusFromResponse(respOk, data){
    const statusEl = qs('#status');
    if (!statusEl) return;
    if (!respOk || data.error){
      statusEl.className = 'badge bg-danger';
      statusEl.textContent = `Error (${data.status || ''})`;
    } else {
      statusEl.className = 'badge bg-success';
      statusEl.textContent = 'Success';
    }
  }

  function renderRawJson(data){
    const rawPre = qs('#raw-json');
    if (rawPre){
      try { rawPre.textContent = JSON.stringify(data, null, 2); } catch { rawPre.textContent = String(data); }
    }
  }

  function renderResult(el, data){
    if (!el) return;
    el.textContent = JSON.stringify(data, null, 2);
  }

  function getBasePath(){
    try {
      const scripts = Array.from(document.scripts);
      // Find our script tag path and infer basePath from it
      const me = scripts.find(s => s.src && /\/javascripts\/main\.js(?:$|[?#])/.test(s.src));
      if (!me || !me.src) return '/';
      const url = new URL(me.src, window.location.origin);
      const path = url.pathname;
      const idx = path.lastIndexOf('/javascripts/main.js');
      if (idx >= 0) return path.slice(0, idx + 1);
      // Fallback to root
      return '/';
    } catch(_) { return '/'; }
  }

  function buildFetchHeaders(form){
    const headers = {
      'Content-Type': 'application/json'
    };
    const headersEl = qs('textarea[name="headers"]', form) || qs('#headers-text');
    if (!headersEl || !headersEl.value || !headersEl.value.trim()) return headers;

    try {
      const parsed = JSON.parse(headersEl.value);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return headers;
      Object.entries(parsed).forEach(([key, value]) => {
        if (!key) return;
        if (value === undefined || value === null) return;
        headers[key] = String(value);
      });
    } catch (_) {
      // Keep the request working even if the textarea contains invalid JSON.
    }

    // The API expects a JSON body regardless of any textarea override.
    headers['Content-Type'] = 'application/json';
    return headers;
  }

  async function handleSubmit(form, isPoll){
    console.log('handleSubmit', form, isPoll);
    const resultEl = qs('#result');
    const params = new URLSearchParams(toQueryFromForm(form));
    const body = {};
    for (const [key, value] of params.entries()) {
      body[key] = value;
    }
    const href = form.action;
    // Clear previous
    renderResult(resultEl, '');
    renderRawJson('');
    clearTrace();
    const pollCta = qs('#poll-cta');
    if (pollCta) pollCta.innerHTML = '';

    showBusy();
    disableForm(form, true);
    let resp;
    try {
      resp = await fetch(href, {
        method: 'POST',
        headers: buildFetchHeaders(form),
        body: JSON.stringify(body),
        redirect: 'follow',
        credentials: 'same-origin'
      });

      console.log('Response:', resp);

      // If server forced us to the login page, navigate there in the main window
      const ct = (resp && resp.headers && resp.headers.get && (resp.headers.get('content-type') || '')) || '';
      const isHtml = /text\/html/i.test(ct);
      const isAuthError = resp && (resp.status === 401 || resp.status === 403);
      if ((resp && resp.redirected) || isHtml || isAuthError) {
        const target = (resp && resp.url) || (getBasePath() + 'login');
        try { window.location.assign(target); } catch(_) { window.location.href = target; }
        return; // Don't try to parse JSON
      }

      // Only attempt JSON parsing if response looks like JSON
      const isJson = /application\/json/i.test(ct) || /[+]json/i.test(ct);
      if (!isJson) {
        // Not JSON; as a safety, navigate to login if we got here unexpectedly
        const target = (resp && resp.url) || (getBasePath() + 'login');
        try { window.location.assign(target); } catch(_) { window.location.href = target; }
        return;
      }

      const data = await resp.json();
      renderResult(resultEl, data); // fallback raw area
      renderRawJson(data);          // pretty raw
      if (Array.isArray(data.trace)) renderTrace(data.trace);
      setStatusFromResponse(resp.ok, data);
      // Poll URL CTA
      try {
        const purl = findPollUrl(data);
        if (purl) renderPollCta(purl);
      } catch(_) {}
    } catch (err) {
      console.error('Error:', err);
      const errObj = { error: true, message: String(err) };
      renderResult(resultEl, errObj);
      renderRawJson(errObj);
      setStatusFromResponse(false, { status: 0, error: true });

      console.log('Response:', resp);

      // Last resort: navigate to the API URL so the browser follows the 302 and lands on login
      try { window.location.assign(href); } catch(_) { window.location.href = href; }
      return;

    } finally {
      disableForm(form, false);
      hideBusy();
    }
  }

  // handle API tool forms
  qsa('form.js-api-form').forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await handleSubmit(form, false);
    });
  });

  // handle poll form
  qsa('form.js-poll-form').forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await handleSubmit(form, true);
    });
  });

  // Prefill Poll page input from ?url= (Base64) if present
  (function prefillPollUrl(){
    const form = qs('form.js-poll-form');
    const input = form ? qs('input[name="url"]', form) : null;
    if (!form || !input) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const b64 = params.get('url');
      if (!b64) return;
      const decoded = b64ToUtf8(b64);
      if (decoded && /^https?:\/\//i.test(decoded)) {
        input.value = decoded;
      }
    } catch (_) { /* ignore */ }
  })();

  // SSE / No SSE buttons for Request Headers
  (function initHeaderSSEButtons(){
    qsa('textarea[name="headers"], textarea#headers-text').forEach(textarea => {
      const container = textarea.parentElement;
      if (!container) return;

      // Look for the header row container (d-flex)
      const headerRow = container.querySelector('.d-flex.align-items-center.justify-content-between.mb-2');
      if (!headerRow) return;

      // Check if it's the right box by checking for "Request Headers" text in nearby h3
      const title = headerRow.querySelector('h3');
      if (!title || !/Request Headers/i.test(title.textContent)) return;

      // Create button group
      const btnGroup = document.createElement('div');
      btnGroup.className = 'btn-group btn-group-sm';
      btnGroup.innerHTML = `
        <button type="button" class="btn btn-outline-secondary js-sse-btn">SSE</button>
        <button type="button" class="btn btn-outline-secondary js-no-sse-btn">No SSE</button>
        <button type="button" class="btn btn-outline-secondary js-add-val-btn">Add Response Validation</button>
      `;

      headerRow.appendChild(btnGroup);

      const sseBtn = btnGroup.querySelector('.js-sse-btn');
      const noSseBtn = btnGroup.querySelector('.js-no-sse-btn');
      const addValBtn = btnGroup.querySelector('.js-add-val-btn');

      const sseHeader = '"Accept": "application/json, text/event-stream"';
      const noSseHeader = '"Accept": "application/json"';

      addValBtn.addEventListener('click', () => {
        try {
          let h = {};
          if (textarea.value.trim()) {
            h = JSON.parse(textarea.value);
          }
          h["x-debug-response-schema"] = "1";
          textarea.value = JSON.stringify(h, null, 2);
        } catch (e) {
          // If JSON is invalid, try to fix it or just alert
          alert("Could not add header: Current text is not valid JSON.");
        }
      });

      sseBtn.addEventListener('click', () => {
        if (!textarea.value.includes(sseHeader)) {
          if (textarea.value.includes(noSseHeader)) {
            textarea.value = textarea.value.replace(noSseHeader, sseHeader);
          } else {
            // If neither is present, it might be a manual edit that changed it.
            // Let's try to be smart or just append if it's JSON.
            try {
              let h = JSON.parse(textarea.value);
              h["Accept"] = "application/json, text/event-stream";
              textarea.value = JSON.stringify(h, null, 2);
            } catch (e) {
              // Fallback to simple replace if JSON is invalid (though it shouldn't be for this tool to work)
              textarea.value = textarea.value.replace(/"Accept":\s*"[^"]*"/, sseHeader);
            }
          }
        }
      });

      noSseBtn.addEventListener('click', () => {
        if (!textarea.value.includes(noSseHeader)) {
          if (textarea.value.includes(sseHeader)) {
            textarea.value = textarea.value.replace(sseHeader, noSseHeader);
          } else {
            try {
              let h = JSON.parse(textarea.value);
              h["Accept"] = "application/json";
              textarea.value = JSON.stringify(h, null, 2);
            } catch (e) {
              textarea.value = textarea.value.replace(/"Accept":\s*"[^"]*"/, noSseHeader);
            }
          }
        }
      });
    });
  })();
})();
