const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));
const { v4: uuidv4 } = require('uuid');

const MCP_PROTOCOL_VERSION = '2025-11-21';

function baseHeaders(includeSessionId) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
    'Authorization': `Bearer ${process.env.ADCP_AUTH_TOKEN}` || '',
    // 'x-adcp-auth': process.env.ADCP_AUTH_TOKEN || '',
    'x-adcp-tenant': process.env.ADCP_TENANT || 'ozone'
  };
  if (includeSessionId) headers['mcp-session-id'] = includeSessionId;
  return headers;
}

function maskHeaders(headers) {
  return headers;
}

function nowIso() {
  return new Date().toISOString();
}

function applyHeaderOverride(headers, headersOverride = null, { replaceHeaders = false, sessionId = null, allowSessionHeader = true } = {}) {
  if (!headersOverride || typeof headersOverride !== 'object') return headers;

  let nextHeaders;
  if (replaceHeaders) {
    nextHeaders = { ...headersOverride };
  } else {
    nextHeaders = { ...headers, ...headersOverride };
  }

  if (sessionId) {
    if (!headersOverride['mcp-session-id']) {
      nextHeaders['mcp-session-id'] = sessionId;
    }
  } else if (!allowSessionHeader) {
    delete nextHeaders['mcp-session-id'];
  }

  return nextHeaders;
}

/**
 *  *This is the standard way of initializing the MCP connection. Not the scope 3 requirement.
 *  *
 * @param trace
 * @return {Promise<*>}
 */
async function initialize(trace, headersOverride = null, replaceHeaders = false) {
  const payload = {
    jsonrpc: '2.0',
    method: 'initialize',
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'node-adcp-client', version: '0.1.0' }
    },
    id: parseInt(Math.random() * 999999)
  };
  let headers = baseHeaders();
  headers = applyHeaderOverride(headers, headersOverride, { replaceHeaders, allowSessionHeader: false });
  const reqTime = nowIso();
  console.log('sending payload ', JSON.stringify(payload));
  const resp = await fetch(process.env.ADCP_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });
  if (trace) {
    const bodyText = await resp.text().catch(() => '');
    let bodyParsed;
    try { bodyParsed = JSON.parse(bodyText); } catch (_) { bodyParsed = bodyText; }
    trace.push({
      step: 'initialize',
      request_time: reqTime,
      response_time: nowIso(),
      request: { url: process.env.ADCP_MCP_URL, headers: maskHeaders(headers), body: payload },
      response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()), body: bodyParsed }
    });
    // reconstruct Response for further reads
  }
  if (!resp.ok) {
    throw new Error(`Initialize failed: HTTP ${resp.status}`);
  }
  const sessionId = resp.headers.get('mcp-session-id');
  if (!sessionId) throw new Error('No mcp-session-id header in response');
  return sessionId;
}


async function mcpInitialize(trace, headersOverride = null, replaceHeaders = false) {
  const payload = {
    jsonrpc: '2.0',
    method: 'mcp-initialize',
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'node-adcp-client', version: '0.1.0' }
      , session_id: uuidv4()
    }
  };
  let headers = baseHeaders();
  headers = applyHeaderOverride(headers, headersOverride, { replaceHeaders, allowSessionHeader: false });
  const reqTime = nowIso();
  const resp = await fetch(process.env.ADCP_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });
  if (trace) {
    const bodyText = await resp.text().catch(() => '');
    let bodyParsed;
    try { bodyParsed = JSON.parse(bodyText); } catch (_) { bodyParsed = bodyText; }
    trace.push({
      step: 'mcp-initialize',
      request_time: reqTime,
      response_time: nowIso(),
      request: { url: process.env.ADCP_MCP_URL, headers: maskHeaders(headers), body: payload },
      response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()), body: bodyParsed }
    });
    // reconstruct Response for further reads
  }
  if (!resp.ok) {
    throw new Error(`MCP-Initialize failed: HTTP ${resp.status}`);
  }
  const sessionId = resp.headers.get('mcp-session-id');
  if (!sessionId) throw new Error('No mcp-session-id header in response');
  return sessionId;
}


async function mcpSendInitializedNotification(sessionId, trace, headersOverride = null, replaceHeaders = false) {
  const payload = {
    jsonrpc: '2.0',
    method: 'notifications/initialized',
    params: {  }
  };
  let headers = baseHeaders(sessionId);
  headers = applyHeaderOverride(headers, headersOverride, { replaceHeaders, sessionId });
  const reqTime = nowIso();
  const resp = await fetch(process.env.ADCP_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });
  if (trace) {
    const bodyText = await resp.text().catch(() => '');
    let bodyParsed;
    try { bodyParsed = JSON.parse(bodyText); } catch (_) { bodyParsed = bodyText; }
    trace.push({
      step: 'notifications/initialized',
      request_time: reqTime,
      response_time: nowIso(),
      request: { url: process.env.ADCP_MCP_URL, headers: maskHeaders(headers), body: payload },
      response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()), body: bodyParsed }
    });
  }
  return resp.ok;
}

function buildToolsCallPayload(toolName, includeBriefAndManifest, pushNotificationConfig, payloadOverride = null) {
  let args = {};
  if (toolName === 'create_media_buy' || toolName === 'update_media_buy') {
    if (payloadOverride) {
      args = payloadOverride;
    } else {
      args = {
        buyer_ref: 'ref-' + uuidv4(),
        packages: [{
          buyer_ref: 'pkg-' + uuidv4(),
          product_id: 'productId1',
          budget: 1000,
          pricing_option_id: 'ppc'
        }],
        brand_manifest: { url: 'https://acmecorp.com', name: 'ACME Corporation', colors: { primary: '#FF6B35' } },
        start_time: '2025-12-01T00:00:00Z',
        end_time: '2025-12-31T23:59:59Z',
        context: {}
      };
      if (toolName === 'update_media_buy') {
        args.media_buy_id = 'YOUR_MEDIA_BUY_ID_HERE';
      }
    }
  } else if (toolName === 'sync_creatives') {
    if (payloadOverride) {
      args = payloadOverride;
    } else {
      args = {
        creatives: [
          {
            creative_id: 'oz999xxy',
            name: 'Brand Hero Video 30s',
            format_id: {
              agent_url: 'https://creative.adcontextprotocol.org',
              id: 'video_1920x1080'
            },
            assets: {
              main_video: {
                url: 'https://cdn.example.com/hero-video-999.mp4',
                width: 1920,
                height: 1080,
                duration_ms: 30000
              },
              click_url: {
                url: 'https://www.somesitexyz.com/999handler'
              }
            }
          }
        ],
        assignments: {
          oz999xxy: ['8de9e505-fb9e-4597-bae5-d06cb0319e34']
        },
        creative_ids: ['oz999xxy', 'bad_id']
      };
    }
  } else if (toolName === 'get_products') {
    args = payloadOverride;
  }
  const randomId = uuidv4().slice(0,8);
  const payload = {
    jsonrpc: '2.0',
    id: `${toolName}-${randomId}`,
    method: 'tools/call',
    params: { name: toolName, arguments: args }
  };
  if (pushNotificationConfig) payload.params.push_notification_config = pushNotificationConfig;
  return payload;
}

function buildToolsListPayload() {
  return { jsonrpc: '2.0', id: 'tools-list-1', method: 'tools/list', params: {} };
}

async function parseMaybeSse(resp) {
  const ctype = (resp.headers.get('content-type') || '').toLowerCase();
  const text = await resp.text();
  // If it's not SSE, try to parse JSON directly so callers can inspect fields like `poll_url`.
  if (!ctype.startsWith('text/event-stream')) {
    console.log('NOT sse response (wrong header)');
    try {
      const obj = JSON.parse(text);
      // Normalize to the same shape used for SSE parsing
      return { events: [obj], raw: text };
    } catch (_) {
      // Not JSON; return as raw text in the standard shape
      return { events: [{ non_json: text }], raw: text };
    }
  }
  console.log('SSE response');
  // SSE mode: split into events and parse each `data:` block when possible
  const lines = text.split(/\r?\n/);
  const results = [];
  const rawChunks = [];
  let current = [];
  for (const line of lines) {
    rawChunks.push(line);
    if (!line.trim()) {
      if (current.length > 0) {
        const dataLines = current.filter(l => l.startsWith('data: ')).map(l => l.slice(6));
        const dataStr = dataLines.join('\n');
        try { results.push(JSON.parse(dataStr)); } catch { results.push({ non_json: dataStr }); }
        current = [];
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0) {
    const dataLines = current.filter(l => l.startsWith('data: ')).map(l => l.slice(6));
    const dataStr = dataLines.join('\n');
    try { results.push(JSON.parse(dataStr)); } catch { results.push({ non_json: dataStr }); }
  }
  return { events: results, raw: rawChunks.join('\n') };
}

async function mcpToolsCall(toolName, includeBriefAndManifest, { doInit = true, initType = 'scope3', pushNotificationConfig = null, payloadOverride = null, headersOverride = null, replaceHeaders = false } = {}) {
  const trace = [];
  let headers;
  let sessionId = null;
  try {
    if (doInit) {
      if (initType === 'standard') {
        sessionId = await initialize(trace, headersOverride, replaceHeaders);
        headers = baseHeaders(sessionId);
        await mcpSendInitializedNotification(sessionId, trace, headersOverride, replaceHeaders);
      } else {
        // sessionId = await mcpInitialize(trace, headersOverride);
        sessionId = await initialize(trace, headersOverride, replaceHeaders);
        headers = baseHeaders(sessionId);
        // no initialized notification for scope3 init
      }
    } else {
      headers = baseHeaders();
    }
  } catch (e) {
    return { error: true, status: 500, body: String(e), trace };
  }

  // Merge in header overrides by default. Some pages need exact header replacement.
  if (headersOverride && typeof headersOverride === 'object') {
    console.log('processing headersOverride');
    headers = applyHeaderOverride(headers, headersOverride, { replaceHeaders, sessionId });
  }

  console.log('headers are now', headers);

  // Build or use override payload
  let payload;
  // if (payloadOverride && typeof payloadOverride === 'object') {
  //   payload = payloadOverride;
  // } else {
    payload = buildToolsCallPayload(toolName, includeBriefAndManifest, pushNotificationConfig, payloadOverride);
  // }

  const reqTime = nowIso();
  console.log(`[mcpToolsCall:${toolName}] Final headers:`, JSON.stringify(maskHeaders(headers), null, 2));
  console.log('going to fetch url:', process.env.ADCP_MCP_URL);
  console.log('sending body:', JSON.stringify(payload));
  const resp = await fetch(process.env.ADCP_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });

  const entry = {
    step: `tools/call:${toolName}`,
    request_time: reqTime,
    response_time: nowIso(),
    request: { url: process.env.ADCP_MCP_URL, headers: maskHeaders(headers), body: payload },
    response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()) }
  };

  if (!resp.ok) {
    console.log('** FAILED:', resp.status, resp.statusText);
    const bodyText = await resp.text().catch(() => '');
    entry.response.body = bodyText;
    trace.push(entry);
    return { error: true, status: resp.status, body: bodyText, trace };
  }

  const parsed = await parseMaybeSse(resp);
  entry.response.body = parsed;
  trace.push(entry);
  console.log('going to return', { error: false, status: resp.status, ...parsed, trace });
  return { error: false, status: resp.status, ...parsed, trace };
}

async function mcpToolsList({ doInit = true, initType = 'scope3', headersOverride = null } = {}) {
  const trace = [];
  let headers;
  let sessionId = null;
  try {
    if (doInit) {
      if (initType === 'standard') {
        sessionId = await initialize(trace, headersOverride);
        headers = baseHeaders(sessionId);
        await mcpSendInitializedNotification(sessionId, trace, headersOverride);
      } else {
        // sessionId = await mcpInitialize(trace, headersOverride);
        sessionId = await initialize(trace, headersOverride);
        headers = baseHeaders(sessionId);
        // no initialized notification for scope3 init
      }
    } else {
      headers = baseHeaders();
    }
  } catch (e) {
    return { error: true, status: 500, body: String(e), trace };
  }

  // Merge in any header overrides from caller, but preserve session header if present
  if (headersOverride && typeof headersOverride === 'object') {
    const merged = { ...headers, ...headersOverride };
    // Preserve mcp-session-id from initialization only if the override doesn't provide a specific one
    if (sessionId && !headersOverride['mcp-session-id']) {
      merged['mcp-session-id'] = sessionId;
    }
    headers = merged;
  }

  const payload = buildToolsListPayload();
  const reqTime = nowIso();
  console.log('[mcpToolsList] Final headers:', JSON.stringify(maskHeaders(headers), null, 2));
  const resp = await fetch(process.env.ADCP_MCP_URL, {
    method: 'POST', headers, body: JSON.stringify(payload)
  });
  const entry = {
    step: 'tools/list',
    request_time: reqTime,
    response_time: nowIso(),
    request: { url: process.env.ADCP_MCP_URL, headers: maskHeaders(headers), body: payload },
    response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()) }
  };
  const bodyText = await resp.text().catch(() => '');
  try {
    entry.response.body = JSON.parse(bodyText);
    console.log('** SUCCESS parsing bodyText into JSON:', bodyText);
  } catch {
    console.log('** FAILED to parse bodyText into JSON:', bodyText);
    entry.response.body = bodyText;
  }
  trace.push(entry);
  if (!resp.ok) return { error: true, status: resp.status, body: entry.response.body, trace };
  return { error: false, status: resp.status, body: entry.response.body, trace };
}

async function pollUrl(url, headersOverride = null) {
  const trace = [];
  if (!url) return { error: true, status: 400, body: "Missing 'url' parameter", trace };
  if (!(url.startsWith('http://localhost') || url.startsWith('https://adcp.ardm.io'))) {
    return { error: true, status: 400, body: 'Invalid URL - disallowed domain', trace };
    }
  let headers = baseHeaders();
  if (headersOverride && typeof headersOverride === 'object') {
    headers = { ...headers, ...headersOverride };
  }
  const reqTime = nowIso();
  console.log('[pollUrl] Final headers:', JSON.stringify(maskHeaders(headers), null, 2));
  try {
    const resp = await fetch(url, { method: 'GET', headers });
    const bodyText = await resp.json().catch(() => '');
    const entry = {
      step: 'poll',
      request_time: reqTime,
      response_time: nowIso(),
      request: { url, headers: maskHeaders(headers) },
      response: { status: resp.status, headers: Object.fromEntries(resp.headers.entries()), body: bodyText }
    };
    trace.push(entry);
    if (!resp.ok) return { error: true, status: resp.status, body: bodyText, trace };
    return { error: false, status: resp.status, body: bodyText, trace };
  } catch (e) {
    trace.push({ step: 'poll', request_time: reqTime, response_time: nowIso(), request: { url, headers: maskHeaders(headers) }, response: { status: 500, body: String(e) } });
    return { error: true, status: 500, body: String(e), trace };
  }
}

function buildHeadersPreview() {
  // Build headers without placeholder session as per user request
  const headers = baseHeaders();
  return headers;
}

module.exports = { mcpToolsCall, mcpToolsList, pollUrl, buildToolsCallPayload, buildToolsListPayload, buildHeadersPreview };
