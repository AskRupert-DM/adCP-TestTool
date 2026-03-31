/**
 * updateMediaBuyLinks.js
 *
 * Parses update_media_buy responses and generates links to view the updated
 * media buy in the UI tool.
 */
(function() {
  'use strict';

  function getAdcpUiBaseUrl() {
    let raw = '';
    try {
      const cfgScript = document.getElementById('update-media-buy-links-script');
      if (cfgScript && cfgScript.dataset && cfgScript.dataset.adcpUiUrl !== undefined) {
        raw = String(cfgScript.dataset.adcpUiUrl);
      }
    } catch (_) {
      raw = '';
    }

    const trimmed = String(raw || '').trim();
    const base = trimmed || 'https://adcp.ozpr.cloud/ui';
    return base.replace(/\/+$/, '');
  }

  /**
   * Extract media_buy_id from the response
   */
  function extractMediaBuyId(responseData) {
    if (!responseData) return null;

    if (Array.isArray(responseData.events)) {
      for (let i = responseData.events.length - 1; i >= 0; i--) {
        const event = responseData.events[i];
        if (event && event.result) {
          if (event.result.media_buy_id) {
            return event.result.media_buy_id;
          }
          if (event.result.structuredContent &&
              event.result.structuredContent.media_buy_id) {
            return event.result.structuredContent.media_buy_id;
          }
        }
      }
    }

    if (responseData.result && responseData.result.media_buy_id) {
      return responseData.result.media_buy_id;
    }

    if (responseData.result &&
        responseData.result.structuredContent &&
        responseData.result.structuredContent.media_buy_id) {
      return responseData.result.structuredContent.media_buy_id;
    }

    return null;
  }

  /**
   * Extract error from the response
   */
  function extractError(responseData) {
    if (!responseData) return null;

    if (responseData.error && typeof responseData.error === 'object') {
      return responseData.error;
    }

    if (Array.isArray(responseData.events)) {
      for (let i = responseData.events.length - 1; i >= 0; i--) {
        const event = responseData.events[i];
        if (event && event.error) {
          return event.error || event.result?.error || { message: 'Unknown error in events' };
        }
      }
    }
    console.log('did not extract error from response', responseData, 'events:', responseData.events);
    return null;
  }

  /**
   * Render the links container
   */
  function renderLinksContainer() {
    let container = document.getElementById('media-buy-links-container');
    if (container) {
      container.innerHTML = '';
      return container;
    }

    container = document.createElement('section');
    container.id = 'media-buy-links-container';
    container.className = 'media-buy-links mt-4 mb-4';

    const traceContainer = document.getElementById('trace-container');
    if (traceContainer && traceContainer.parentNode) {
      traceContainer.parentNode.insertBefore(container, traceContainer);
    } else {
      const resultsSection = document.querySelector('section.results');
      if (resultsSection) {
        resultsSection.insertBefore(container, resultsSection.firstChild);
      }
    }

    return container;
  }

  /**
   * Render the links for the media buy
   */
  function renderLinks(mediaBuyId) {
    const container = renderLinksContainer();

    if (!mediaBuyId) {
      container.innerHTML = '';
      return;
    }

    const header = document.createElement('h3');
    header.className = 'h6 mb-3';
    header.textContent = 'Media Buy Links';
    container.appendChild(header);

    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-success border-2';
    alertDiv.setAttribute('role', 'alert');

    const linkContainer = document.createElement('div');
    linkContainer.className = 'd-flex flex-column gap-2';

    const link = document.createElement('a');
    link.href = `${getAdcpUiBaseUrl()}/tasks/${mediaBuyId}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'btn btn-primary';
    link.innerHTML = '<i class="bi bi-box-arrow-up-right me-2"></i>See the Media Buy "Task" in the UI tool';

    const idDisplay = document.createElement('div');
    idDisplay.className = 'small text-muted mt-2';
    idDisplay.innerHTML = `<strong>media_buy_id:</strong> <code>${mediaBuyId}</code>`;

    linkContainer.appendChild(link);
    linkContainer.appendChild(idDisplay);
    alertDiv.appendChild(linkContainer);
    container.appendChild(alertDiv);
  }

  /**
   * Render error information
   */
  function renderError(error) {
    const container = renderLinksContainer();

    if (!error) {
      container.innerHTML = '';
      return;
    }

    const header = document.createElement('h3');
    header.className = 'h6 mb-3';
    header.textContent = 'Update Media Buy Error';
    container.appendChild(header);

    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger border-2';
    alertDiv.setAttribute('role', 'alert');

    const errorContent = document.createElement('div');
    errorContent.className = 'd-flex flex-column gap-2';

    const message = document.createElement('div');
    message.innerHTML = `<strong>Error:</strong> ${error.message || 'Unknown error'}`;
    errorContent.appendChild(message);

    if (error.code !== undefined) {
      const code = document.createElement('div');
      code.className = 'small';
      code.innerHTML = `<strong>Code:</strong> <code>${error.code}</code>`;
      errorContent.appendChild(code);
    }

    if (error.data) {
      const dataPre = document.createElement('pre');
      dataPre.className = 'small mt-2 p-2 bg-white border rounded mb-0';
      dataPre.textContent = JSON.stringify(error.data, null, 2);
      errorContent.appendChild(dataPre);
    }

    alertDiv.appendChild(errorContent);
    container.appendChild(alertDiv);
  }

  /**
   * Clear the links display
   */
  function clearLinks() {
    const container = document.getElementById('media-buy-links-container');
    if (container) {
      container.innerHTML = '';
    }
  }

  /**
   * Process the response data and render links if applicable
   */
  function processUpdateMediaBuyResponse(responseData) {
    const error = extractError(responseData);
    if (error) {
      renderError(error);
      return;
    }

    const mediaBuyId = extractMediaBuyId(responseData);
    if (!mediaBuyId) {
      clearLinks();
      return;
    }
    renderLinks(mediaBuyId);
  }

  /**
   * Hook into the existing form submission to intercept responses
   */
  function initUpdateMediaBuyLinks() {
    const isUpdateMediaBuyPage = window.location.pathname.includes('update_media_buy');
    const form = document.querySelector('form.js-api-form');
    const formActionMatches = form && form.action && form.action.includes('update_media_buy');

    if (!isUpdateMediaBuyPage && !formActionMatches) {
      return;
    }

    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      const response = await originalFetch.apply(this, args);
      const url = args[0];

      if (typeof url === 'string' && url.includes('update_media_buy')) {
        const clonedResponse = response.clone();
        try {
          const contentType = clonedResponse.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await clonedResponse.json();
            setTimeout(() => {
              processUpdateMediaBuyResponse(data);
            }, 100);
          }
        } catch (err) {
          console.error('updateMediaBuyLinks: Error processing response:', err);
        }
      }
      return response;
    };

    if (form) {
      form.addEventListener('submit', () => {
        clearLinks();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUpdateMediaBuyLinks);
  } else {
    initUpdateMediaBuyLinks();
  }
})();
