/**
 * getProductsTemplates.js
 *
 * Parses get_products responses and generates create_media_buy request templates.
 * Displays up to 3 templates based on the products returned:
 * - Template 1: Single package (first product)
 * - Template 2: Two packages (first two products)
 * - Template 3: All packages (all products)
 */
(function() {
  'use strict';

  // Utility functions
  function generateRandomChars(length) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  function generateGUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function randomFloat(min, max, decimals) {
    const val = Math.random() * (max - min) + min;
    return parseFloat(val.toFixed(decimals || 2));
  }

  function pickRandomElement(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /**
   * Extract products array from the response, handling both SSE and non-SSE formats
   * The server returns a wrapper: {error, status, events, raw, trace}
   * The actual JSON-RPC response is inside events array
   */
  function extractProducts(responseData) {
    if (!responseData) return null;

    // Check for error in wrapper
    if (responseData.error === true) {
      return null;
    }

    // The server wraps the response - look for events array first
    if (Array.isArray(responseData.events)) {
      // Find the JSON-RPC response in events (usually the last one with result)
      for (let i = responseData.events.length - 1; i >= 0; i--) {
        const event = responseData.events[i];

        if (event && event.result) {
          // Non-SSE format: result.products directly
          if (Array.isArray(event.result.products)) {
            return event.result.products;
          }

          // SSE format: result.structuredContent.products
          if (event.result.structuredContent &&
              Array.isArray(event.result.structuredContent.products)) {
            return event.result.structuredContent.products;
          }
        }
      }
    }

    // Direct format (non-wrapped): result.products directly
    if (responseData.result && Array.isArray(responseData.result.products)) {
      return responseData.result.products;
    }

    // Direct SSE format: result.structuredContent.products
    if (responseData.result &&
        responseData.result.structuredContent &&
        Array.isArray(responseData.result.structuredContent.products)) {
      return responseData.result.structuredContent.products;
    }

    // Check if there's an error in result
    if (responseData.result && responseData.result.isError) {
      return null;
    }

    return null;
  }

  /**
   * Create a single package object from a product
   */
  function createPackageFromProduct(product) {
    // Pick a random pricing option
    const pricingOptions = product.pricing_options || [];
    const selectedPricingOption = pickRandomElement(pricingOptions);
    const pricingOptionId = selectedPricingOption ? selectedPricingOption.pricing_option_id : 'default_cpm';

    return {
      buyer_ref: generateGUID(),
      product_id: product.product_id,
      budget: randomInt(1000, 100000),
      pricing_option_id: pricingOptionId,
      bid_price: randomFloat(2.10, 12.50, 2),
      impressions: randomInt(100000, 500000),
      paused: true,
      pacing: "asap",
      targeting_overlay: {
        axe_include_segment: generateRandomChars(10)
      }
    };
  }

  /**
   * Create a create_media_buy request template with the given packages
   */
  function createMediaBuyTemplate(packages) {
    return {
      jsonrpc: "2.0",
      id: "create_media_buy-" + generateRandomChars(8),
      method: "tools/call",
      params: {
        name: "create_media_buy",
        arguments: {
          buyer_ref: generateGUID(),
          packages: packages,
          brand_manifest: {
            url: "https://acmecorp.com",
            name: "ACME Corporation",
            colors: {
              primary: "#FF6B35"
            }
          },
          start_time: "2025-12-01T00:00:00Z",
          end_time: "2026-12-31T23:59:59Z",
          "reporting_webhook": {
            "url": "https://www.ardm.io/ozone/20260127_adcp/client.php",
            "token": "client_validation_token_1234",
            "authentication": {
              "schemes": ["HMAC-SHA256"],
              "credentials": "super_secret_shared_key_minimum_32_chars_long_12345"
            },
            "reporting_frequency": "daily",
            "requested_metrics": [
              "impressions",
              "spend",
              "clicks",
              "ctr",
              "video_completions",
              "completion_rate",
              "conversions",
              "viewability",
              "engagement_rate"
            ]
          },
          context: {}
        }
      }
    };
  }

  /**
   * Generate up to 3 templates based on the products
   */
  function generateTemplates(products) {
    if (!products || products.length === 0) return [];

    const templates = [];

    // Template 1: Single package (first product)
    if (products.length >= 1) {
      const pkg1 = createPackageFromProduct(products[0]);
      templates.push({
        label: "1 Package (First Product)",
        description: `Product: ${products[0].name || products[0].product_id}`,
        template: createMediaBuyTemplate([pkg1])
      });
    }

    // Template 2: Two packages (first two products)
    if (products.length >= 2) {
      const pkg1 = createPackageFromProduct(products[0]);
      const pkg2 = createPackageFromProduct(products[1]);
      templates.push({
        label: "2 Packages (First Two Products)",
        description: `Products: ${products[0].name || products[0].product_id}, ${products[1].name || products[1].product_id}`,
        template: createMediaBuyTemplate([pkg1, pkg2])
      });
    }

    // Template 3: All packages (all products)
    if (products.length >= 1) {
      const allPackages = products.map(p => createPackageFromProduct(p));
      templates.push({
        label: `All Packages (${products.length} Product${products.length > 1 ? 's' : ''})`,
        description: `All ${products.length} product(s) from the response`,
        template: createMediaBuyTemplate(allPackages)
      });
    }

    return templates;
  }

  /**
   * Render the templates container with Bootstrap cards
   */
  function renderTemplatesContainer() {
    // Check if container already exists
    let container = document.getElementById('media-buy-templates-container');
    if (container) {
      container.innerHTML = '';
      return container;
    }

    // Create new container
    container = document.createElement('section');
    container.id = 'media-buy-templates-container';
    container.className = 'media-buy-templates mt-4 mb-4';

    // Find the trace container to insert before it
    const traceContainer = document.getElementById('trace-container');
    if (traceContainer && traceContainer.parentNode) {
      traceContainer.parentNode.insertBefore(container, traceContainer);
    } else {
      // Fallback: append to results section
      const resultsSection = document.querySelector('section.results');
      if (resultsSection) {
        resultsSection.insertBefore(container, resultsSection.firstChild);
      }
    }

    return container;
  }

  /**
   * Copy text to clipboard
   */
  function copyToClipboard(text, button) {
    navigator.clipboard.writeText(text).then(() => {
      const originalText = button.textContent;
      button.textContent = 'Copied!';
      button.classList.remove('btn-outline-primary');
      button.classList.add('btn-success');
      setTimeout(() => {
        button.textContent = originalText;
        button.classList.remove('btn-success');
        button.classList.add('btn-outline-primary');
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy:', err);
      alert('Failed to copy to clipboard');
    });
  }

  /**
   * Render the templates as Bootstrap cards
   */
  function renderTemplates(templates) {
    const container = renderTemplatesContainer();

    if (!templates || templates.length === 0) {
      container.innerHTML = '';
      return;
    }

    // Create header
    const header = document.createElement('h3');
    header.className = 'h6 mb-3';
    header.textContent = 'Create Media Buy Templates';
    container.appendChild(header);

    // Create info text
    const info = document.createElement('p');
    info.className = 'text-muted small mb-3';
    info.textContent = 'Select a template below to use as a starting point for a create_media_buy request. Click "Copy JSON" to copy the template to your clipboard.';
    container.appendChild(info);

    // Create accordion for templates
    const accordion = document.createElement('div');
    accordion.className = 'accordion';
    accordion.id = 'mediaBuyTemplatesAccordion';

    templates.forEach((tmpl, index) => {
      const itemId = `template-${index}`;
      const headerId = `heading-${index}`;
      const collapseId = `collapse-${index}`;

      const item = document.createElement('div');
      item.className = 'accordion-item';

      // Header
      const headerDiv = document.createElement('h2');
      headerDiv.className = 'accordion-header';
      headerDiv.id = headerId;

      const button = document.createElement('button');
      button.className = 'accordion-button' + (index === 0 ? '' : ' collapsed');
      button.type = 'button';
      button.setAttribute('data-bs-toggle', 'collapse');
      button.setAttribute('data-bs-target', '#' + collapseId);
      button.setAttribute('aria-expanded', index === 0 ? 'true' : 'false');
      button.setAttribute('aria-controls', collapseId);
      button.innerHTML = `<strong>${tmpl.label}</strong><span class="ms-2 text-muted small">${tmpl.description}</span>`;

      headerDiv.appendChild(button);
      item.appendChild(headerDiv);

      // Collapse body
      const collapseDiv = document.createElement('div');
      collapseDiv.id = collapseId;
      collapseDiv.className = 'accordion-collapse collapse' + (index === 0 ? ' show' : '');
      collapseDiv.setAttribute('aria-labelledby', headerId);
      collapseDiv.setAttribute('data-bs-parent', '#mediaBuyTemplatesAccordion');

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'accordion-body';

      // JSON display
      const pre = document.createElement('pre');
      pre.className = 'bg-light p-3 rounded border mb-3';
      pre.style.maxHeight = '400px';
      pre.style.overflow = 'auto';
      pre.style.fontSize = '0.85em';
      const jsonText = JSON.stringify(tmpl.template, null, 2);
      pre.textContent = jsonText;

      // Button group
      const btnGroup = document.createElement('div');
      btnGroup.className = 'd-flex gap-2';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-outline-primary btn-sm';
      copyBtn.textContent = 'Copy JSON';
      copyBtn.addEventListener('click', () => copyToClipboard(jsonText, copyBtn));

      const regenerateBtn = document.createElement('button');
      regenerateBtn.type = 'button';
      regenerateBtn.className = 'btn btn-outline-secondary btn-sm';
      regenerateBtn.textContent = 'Regenerate';
      regenerateBtn.addEventListener('click', () => {
        // Regenerate this specific template
        const products = window._lastGetProductsResponse;
        if (products) {
          const newTemplates = generateTemplates(products);
          if (newTemplates[index]) {
            const newJsonText = JSON.stringify(newTemplates[index].template, null, 2);
            pre.textContent = newJsonText;
            // Update copy button handler
            copyBtn.onclick = () => copyToClipboard(newJsonText, copyBtn);
          }
        }
      });

      btnGroup.appendChild(copyBtn);
      btnGroup.appendChild(regenerateBtn);

      bodyDiv.appendChild(pre);
      bodyDiv.appendChild(btnGroup);
      collapseDiv.appendChild(bodyDiv);
      item.appendChild(collapseDiv);

      accordion.appendChild(item);
    });

    container.appendChild(accordion);
  }

  /**
   * Clear the templates display
   */
  function clearTemplates() {
    const container = document.getElementById('media-buy-templates-container');
    if (container) {
      container.innerHTML = '';
    }
    window._lastGetProductsResponse = null;
  }

  /**
   * Process the response data and render templates if applicable
   */
  function processGetProductsResponse(responseData) {
    const products = extractProducts(responseData);

    if (!products || products.length === 0) {
      clearTemplates();
      return;
    }

    // Store for regeneration
    window._lastGetProductsResponse = products;

    const templates = generateTemplates(products);
    renderTemplates(templates);
  }

  /**
   * Hook into the existing form submission to intercept responses
   */
  function initGetProductsTemplates() {
    // Only run on get_products page - check URL path as well as form action
    const isGetProductsPage = window.location.pathname.includes('get_products');
    const form = document.querySelector('form.js-api-form');

    // Also check if form action contains get_products
    const formActionMatches = form && form.action && form.action.includes('get_products');

    if (!isGetProductsPage && !formActionMatches) {
      return;
    }

    // Store original fetch to intercept responses
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      const response = await originalFetch.apply(this, args);

      // Check if this is a get_products API call
      const url = args[0];

      if (typeof url === 'string' && url.includes('get_products')) {
        // Clone the response so we can read it
        const clonedResponse = response.clone();

        try {
          const contentType = clonedResponse.headers.get('content-type') || '';

          if (contentType.includes('application/json')) {
            const data = await clonedResponse.json();
            // Process after a small delay to ensure main.js has rendered
            setTimeout(() => {
              processGetProductsResponse(data);
            }, 100);
          }
        } catch (err) {
          console.error('getProductsTemplates: Error processing response:', err);
        }
      }

      return response;
    };

    // Clear templates when form is submitted (before new response)
    if (form) {
      form.addEventListener('submit', () => {
        clearTemplates();
      });
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGetProductsTemplates);
  } else {
    initGetProductsTemplates();
  }
})();
