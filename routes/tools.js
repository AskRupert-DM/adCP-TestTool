const express = require('express');
const router = express.Router();
const { mcpToolsCall, mcpToolsList, pollUrl, buildToolsCallPayload, buildToolsListPayload, buildHeadersPreview } = require('../services/adcp');
const json5 = require('json5');

// Pages
router.get('/', async (req, res) => {
  const payload = buildToolsListPayload();
  res.render('tools/index', {
    title: 'Tools List',
    mcp_url: process.env.ADCP_MCP_URL,
    request_payload: JSON.stringify(payload, null, 2),
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/get_products', (req, res) => {
  const payload = buildToolsCallPayload('get_products', true);
  res.render('tools/get_products', {
    title: 'Get Products',
    mcp_url: process.env.ADCP_MCP_URL,
    brand_manifest: JSON.stringify({ name: 'test', url: 'https://scope3.com' }),
    brief: 'millenials looking for luxury cars',
    filters: null,
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/list_creative_formats', (req, res) => {
  const payload = buildToolsCallPayload('list_creative_formats', false);
  res.render('tools/list_creative_formats', {
    title: 'List Creative Formats',
    mcp_url: process.env.ADCP_MCP_URL,
    request_payload: JSON.stringify(payload, null, 2),
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/create_media_buy', (req, res) => {
  const payload = buildToolsCallPayload('create_media_buy', false);
  res.render('tools/create_media_buy', {
    title: 'Create Media Buy',
    mcp_url: process.env.ADCP_MCP_URL,
    adcp_ui_url: process.env.ADCP_UI_URL,
    request_payload: JSON.stringify(payload, null, 2),
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/update_media_buy', (req, res) => {
  const payload = buildToolsCallPayload('update_media_buy', false);
  res.render('tools/update_media_buy', {
    title: 'Update Media Buy',
    mcp_url: process.env.ADCP_MCP_URL,
    adcp_ui_url: process.env.ADCP_UI_URL,
    request_payload: JSON.stringify(payload, null, 2),
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/sync_creatives', (req, res) => {
  const payload = buildToolsCallPayload('sync_creatives', false);
  res.render('tools/sync_creatives', {
    title: 'Sync Creatives',
    mcp_url: process.env.ADCP_MCP_URL,
    adcp_ui_url: process.env.ADCP_UI_URL,
    request_payload: JSON.stringify(payload, null, 2),
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

router.get('/poll', (req, res) => {
  res.render('tools/poll', {
    title: 'Poll',
    request_headers: JSON.stringify(buildHeadersPreview(), null, 2)
  });
});

// APIs
router.post('/api/get_products', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let pnc = null;
  if (data.pnc) {
    try { pnc = JSON.parse(data.pnc); } catch (_) { pnc = null; }
  }

  // Build payload overrides from form fields (tolerant parsing)
  let payloadOverride = null;
  let headersOverride = null;

  function parseJsonOrNull(s) {
    if (s === undefined || s === null) return null;
    const t = String(s).trim();
    if (!t) return null;
    try { return JSON.parse(t); } catch (_) { return null; }
  }

  console.log('req data', data);

  // brand_manifest (JSON), brief (string), filters (JSON possibly null)
  const hasBm = Object.prototype.hasOwnProperty.call(data, 'brand_manifest');
  const hasBrief = Object.prototype.hasOwnProperty.call(data, 'brief');
  const hasFilters = Object.prototype.hasOwnProperty.call(data, 'filters');

  const bm = hasBm ? parseJsonOrNull(data.brand_manifest) : null;
  const brief = hasBrief ? String(data.brief || '').trim() : undefined;
  const filtersRaw = hasFilters ? data.filters : undefined;
  // filters may intentionally be 'null' JSON; preserve that
  console.log('filtersRaw', filtersRaw);
  const filters = hasFilters ? (() => { try { return json5.parse(String(filtersRaw)); } catch (e) { console.log("json5 parse error" , e); return null; } })() : undefined;

  console.log('filters', filters);
  if (hasBm || hasBrief || hasFilters) {
    payloadOverride = {};
    if (bm !== null) payloadOverride.brand_manifest = bm;
    if (hasBrief && brief) payloadOverride.brief = brief;
    if (hasFilters) payloadOverride.filters = filters === undefined ? null : filters;
  }

  console.log('data.headers', data.headers);

  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (e) {
      console.error('json5 parse error', e);
      headersOverride = null;
    }
  }

  console.log('headersOverride', headersOverride);

  const result = await mcpToolsCall('get_products', true, { doInit, initType, pushNotificationConfig: pnc, payloadOverride, headersOverride });
  res.json(result);
});

router.post('/api/list_creative_formats', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  let payloadOverride = null;
  if (data.payload) {
    try {
      const parsed = json5.parse(data.payload);
      if (parsed && parsed.params && parsed.params.arguments) {
        payloadOverride = parsed.params.arguments;
      } else if (parsed && parsed.arguments) {
        payloadOverride = parsed.arguments;
      } else {
        payloadOverride = parsed;
      }
    } catch (_) { payloadOverride = null; }
  }
  const result = await mcpToolsCall('list_creative_formats', false, { doInit, initType, payloadOverride, headersOverride, replaceHeaders: true });
  res.json(result);
});

router.post('/api/create_media_buy', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let pnc = null;
  if (data.pnc) {
    try { pnc = JSON.parse(data.pnc); } catch (_) { pnc = null; }
  }
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  let payloadOverride = null;
  if (data.payload) {
    try {
      const parsed = json5.parse(data.payload);
      // create_media_buy expects arguments object, which might be wrapped in MCP-like structure or just raw args
      if (parsed && parsed.params && parsed.params.arguments) {
        payloadOverride = parsed.params.arguments;
      } else if (parsed && parsed.arguments) {
        payloadOverride = parsed.arguments;
      } else {
        payloadOverride = parsed;
      }
    } catch (e) {
      return res.status(400).json({
        error: 'Invalid JSON payload',
        message: 'The payload field contains invalid or malformed JSON. Please check your JSON syntax and try again.',
        details: e.message
      });
    }
  }
  const result = await mcpToolsCall('create_media_buy', false, { doInit, initType, pushNotificationConfig: pnc, payloadOverride, headersOverride });
  res.json(result);
});

router.post('/api/update_media_buy', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let pnc = null;
  if (data.pnc) {
    try { pnc = JSON.parse(data.pnc); } catch (_) { pnc = null; }
  }
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  let payloadOverride = null;
  if (data.payload) {
    try {
      const parsed = json5.parse(data.payload);
      if (parsed && parsed.params && parsed.params.arguments) {
        payloadOverride = parsed.params.arguments;
      } else if (parsed && parsed.arguments) {
        payloadOverride = parsed.arguments;
      } else {
        payloadOverride = parsed;
      }
    } catch (e) {
      return res.status(400).json({
        error: 'Invalid JSON payload',
        message: 'The payload field contains invalid or malformed JSON. Please check your JSON syntax and try again.',
        details: e.message
      });
    }
  }
  const result = await mcpToolsCall('update_media_buy', false, { doInit, initType, pushNotificationConfig: pnc, payloadOverride, headersOverride });
  res.json(result);
});

router.post('/api/sync_creatives', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let pnc = null;
  if (data.pnc) {
    try { pnc = JSON.parse(data.pnc); } catch (_) { pnc = null; }
  }
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  let payloadOverride = null;
  if (data.payload) {
    try {
      const parsed = json5.parse(data.payload);
      if (parsed && parsed.params && parsed.params.arguments) {
        payloadOverride = parsed.params.arguments;
      } else if (parsed && parsed.arguments) {
        payloadOverride = parsed.arguments;
      } else {
        payloadOverride = parsed;
      }
    } catch (e) {
      return res.status(400).json({
        error: 'Invalid JSON payload',
        message: 'The payload field contains invalid or malformed JSON. Please check your JSON syntax and try again.',
        details: e.message
      });
    }
  }
  const result = await mcpToolsCall('sync_creatives', false, { doInit, initType, pushNotificationConfig: pnc, payloadOverride, headersOverride });
  res.json(result);
});

router.post('/api/tools/list', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  const result = await mcpToolsList({ doInit, initType, headersOverride });
  res.json(result);
});

router.post('/api/tools_list', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const initParam = (data.init || '1') + '';
  const doInit = ['1','true','yes','on'].includes(initParam.toLowerCase());
  const initTypeRaw = ((data.init_type || 'scope3') + '').toLowerCase();
  const initType = initTypeRaw === 'standard' ? 'standard' : 'scope3';
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  const result = await mcpToolsList({ doInit, initType, headersOverride });
  res.json(result);
});

router.post('/api/poll', async (req, res) => {
  const data = req.method === 'POST' ? req.body : req.query;
  const { url } = data;
  let headersOverride = null;
  if (data.headers) {
    try { headersOverride = json5.parse(data.headers); } catch (_) { headersOverride = null; }
  }
  const result = await pollUrl(url, headersOverride);
  res.json(result);
});

module.exports = router;
