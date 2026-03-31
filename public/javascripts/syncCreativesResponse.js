/**
 * syncCreativesResponse.js
 *
 * Parses sync_creatives responses and displays the results in a nicely formatted
 * Bootstrap card above the Request/Response Trace section.
 */
(function() {
  'use strict';

  /**
   * Extract the result from the response, handling both SSE and non-SSE formats
   * and server-wrapped responses
   */
  function extractResult(responseData) {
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
          // Check for isError flag
          if (event.isError === true || event.result.isError === true) {
            return null;
          }

          // Non-SSE format: result directly contains mode and creatives
          if (event.result.mode || event.result.creatives) {
            return event.result;
          }

          // SSE format: result.structuredContent contains the data
          if (event.result.structuredContent &&
              (event.result.structuredContent.mode || event.result.structuredContent.creatives)) {
            return event.result.structuredContent;
          }
        }
      }
    }

    // Direct format (non-wrapped): result directly
    if (responseData.result && (responseData.result.mode || responseData.result.creatives)) {
      return responseData.result;
    }

    // Direct SSE format: result.structuredContent
    if (responseData.result &&
        responseData.result.structuredContent &&
        (responseData.result.structuredContent.mode || responseData.result.structuredContent.creatives)) {
      return responseData.result.structuredContent;
    }

    return null;
  }

  /**
   * Extract JSON-RPC error details from the response
   */
  function extractError(responseData) {
    if (!responseData) return null;

    if (responseData.error && typeof responseData.error === 'object') {
      return responseData.error;
    }

    if (Array.isArray(responseData.events)) {
      for (let i = responseData.events.length - 1; i >= 0; i--) {
        const event = responseData.events[i];
        if (!event) continue;

        if (event.error && typeof event.error === 'object') {
          return event.error;
        }

        if (event.result && event.result.error && typeof event.result.error === 'object') {
          return event.result.error;
        }

        if (event.result && event.result.structuredContent &&
            event.result.structuredContent.error && typeof event.result.structuredContent.error === 'object') {
          return event.result.structuredContent.error;
        }
      }
    }

    if (responseData.result && responseData.result.error && typeof responseData.result.error === 'object') {
      return responseData.result.error;
    }

    if (responseData.result && responseData.result.structuredContent &&
        responseData.result.structuredContent.error && typeof responseData.result.structuredContent.error === 'object') {
      return responseData.result.structuredContent.error;
    }

    return null;
  }

  function getAdcpUiBaseUrl() {
    let raw = '';
    try {
      const cfgScript = document.getElementById('sync-creatives-response-script');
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
   * Render the results container
   */
  function renderResultsContainer() {
    // Check if container already exists
    let container = document.getElementById('sync-creatives-results-container');
    if (container) {
      container.innerHTML = '';
      return container;
    }

    // Create new container
    container = document.createElement('section');
    container.id = 'sync-creatives-results-container';
    container.className = 'sync-creatives-results mt-4 mb-4';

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
   * Render the sync_creatives results card
   */
  function renderResults(result) {
    const container = renderResultsContainer();

    if (!result) {
      container.innerHTML = '';
      return;
    }

    // Create the card
    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'sync-creatives-result-card';

    const cardBody = document.createElement('div');
    cardBody.className = 'card-body';

    // Card title
    const cardTitle = document.createElement('h5');
    cardTitle.className = 'card-title';
    cardTitle.textContent = 'Sync Creatives Result';
    cardBody.appendChild(cardTitle);

    // Mode display
    if (result.mode) {
      const modeDiv = document.createElement('div');
      modeDiv.className = 'mb-3';
      modeDiv.innerHTML = `<strong>Mode:</strong> <span class="badge bg-info">${escapeHtml(result.mode)}</span>`;
      cardBody.appendChild(modeDiv);
    }

    if (result.task_id) {
      const taskId = String(result.task_id);
      const taskDiv = document.createElement('div');
      taskDiv.className = 'mb-3 d-flex align-items-center gap-2 flex-wrap';

      const taskLabel = document.createElement('div');
      taskLabel.innerHTML = `<strong>Task ID:</strong> <code>${escapeHtml(taskId)}</code>`;
      taskDiv.appendChild(taskLabel);

      const taskLink = document.createElement('a');
      taskLink.className = 'btn btn-sm btn-outline-primary';
      taskLink.href = `${getAdcpUiBaseUrl()}/tasks/${encodeURIComponent(taskId)}`;
      taskLink.target = '_blank';
      taskLink.rel = 'noopener';
      taskLink.textContent = 'Open Task in ADCP UI';
      taskDiv.appendChild(taskLink);

      cardBody.appendChild(taskDiv);
    }

    // Creatives list
    if (result.creatives && Array.isArray(result.creatives) && result.creatives.length > 0) {
      const creativesHeader = document.createElement('h6');
      creativesHeader.className = 'mt-3 mb-2';
      creativesHeader.textContent = 'Creatives:';
      cardBody.appendChild(creativesHeader);

      result.creatives.forEach((creative, index) => {
        const creativeCard = renderCreativeItem(creative, index);
        cardBody.appendChild(creativeCard);
      });
    } else {
      const noCreatives = document.createElement('p');
      noCreatives.className = 'text-muted';
      noCreatives.textContent = 'No creatives in response.';
      cardBody.appendChild(noCreatives);
    }

    card.appendChild(cardBody);
    container.appendChild(card);
  }

  /**
   * Render JSON-RPC error details below the JSON Response section
   */
  function renderError(error) {
    const jsonViewSection = document.querySelector('section.json-view');
    if (!jsonViewSection) return;

    let errorContainer = document.getElementById('sync-creatives-error');
    if (!errorContainer) {
      errorContainer = document.createElement('div');
      errorContainer.id = 'sync-creatives-error';
      errorContainer.className = 'mt-3';
      jsonViewSection.appendChild(errorContainer);
    }

    if (!error) {
      errorContainer.innerHTML = '';
      return;
    }

    const details = [];
    if (error.code !== undefined) {
      details.push(`<div><strong>Code:</strong> <code>${escapeHtml(String(error.code))}</code></div>`);
    }
    if (error.message) {
      details.push(`<div><strong>Message:</strong> ${escapeHtml(String(error.message))}</div>`);
    }
    if (error.data) {
      const dataText = typeof error.data === 'string' ? error.data : JSON.stringify(error.data, null, 2);
      details.push(`<div class="mt-2"><strong>Data:</strong><pre class="mb-0">${escapeHtml(String(dataText))}</pre></div>`);
    }

    errorContainer.innerHTML = `
      <div class="alert alert-danger mb-0">
        <h6 class="mb-2">Sync creatives error</h6>
        ${details.join('')}
      </div>
    `;
  }

  /**
   * Render a single creative item
   */
  function renderCreativeItem(creative, index) {
    const hasError = creative.action === 'failed' ||
                     (creative.assignment_errors && creative.assignment_errors.length > 0);

    const itemDiv = document.createElement('div');
    itemDiv.className = `border rounded p-3 mb-2 ${hasError ? 'border-danger bg-danger bg-opacity-10' : 'border-success bg-success bg-opacity-10'}`;

    // Creative ID and Action header
    const headerDiv = document.createElement('div');
    headerDiv.className = 'd-flex justify-content-between align-items-center mb-2';

    const creativeIdSpan = document.createElement('span');
    creativeIdSpan.innerHTML = `<strong>Creative ID:</strong> <code>${escapeHtml(creative.creative_id || 'N/A')}</code>`;
    headerDiv.appendChild(creativeIdSpan);

    // Action badge
    const actionBadge = document.createElement('span');
    let badgeClass = 'bg-secondary';
    if (creative.action === 'created') badgeClass = 'bg-success';
    else if (creative.action === 'updated') badgeClass = 'bg-primary';
    else if (creative.action === 'failed') badgeClass = 'bg-danger';
    actionBadge.className = `badge ${badgeClass}`;
    actionBadge.textContent = creative.action || 'unknown';
    headerDiv.appendChild(actionBadge);

    itemDiv.appendChild(headerDiv);

    // Status (if present)
    if (creative.status) {
      const statusDiv = document.createElement('div');
      const statusClass = creative.status === 'ok' ? 'text-success' : 'text-danger';
      statusDiv.innerHTML = `<strong>Status:</strong> <span class="${statusClass}">${escapeHtml(creative.status)}</span>`;
      itemDiv.appendChild(statusDiv);
    }

    // Action (if present)
    if (creative.action) {
      const actionDiv = document.createElement('div');
      actionDiv.innerHTML = `<strong>Action:</strong> <span>${escapeHtml(creative.action)}</span>`;
      itemDiv.appendChild(actionDiv);
    }

    // Creative edit link (if present)
    if (creative.id) {
      const linkDiv = document.createElement('div');
      linkDiv.className = 'mt-2';

      const editLink = document.createElement('a');
      editLink.className = 'btn btn-sm btn-outline-primary';
      editLink.href = `${getAdcpUiBaseUrl()}/creatives/${encodeURIComponent(String(creative.id))}/edit`;
      editLink.target = '_blank';
      editLink.rel = 'noopener';
      editLink.textContent = 'Open Creative in ADCP UI';
      linkDiv.appendChild(editLink);

      itemDiv.appendChild(linkDiv);
    }

    // Assigned to (if present)
    if (creative.assigned_to && Array.isArray(creative.assigned_to) && creative.assigned_to.length > 0) {
      const assignedDiv = document.createElement('div');
      assignedDiv.className = 'mt-2';
      assignedDiv.innerHTML = `<strong>Assigned to:</strong>`;

      const assignedList = document.createElement('ul');
      assignedList.className = 'mb-0 mt-1';
      creative.assigned_to.forEach(packageId => {
        const li = document.createElement('li');
        li.innerHTML = `<code>${escapeHtml(packageId)}</code>`;
        assignedList.appendChild(li);
      });
      assignedDiv.appendChild(assignedList);
      itemDiv.appendChild(assignedDiv);
    }

    // Assignment errors (if present) - displayed in red
    if (creative.assignment_errors && Array.isArray(creative.assignment_errors) && creative.assignment_errors.length > 0) {
      const errorsDiv = document.createElement('div');
      errorsDiv.className = 'mt-2 text-danger';
      errorsDiv.innerHTML = `<strong>Assignment Errors:</strong>`;

      const errorsList = document.createElement('ul');
      errorsList.className = 'mb-0 mt-1';
      creative.assignment_errors.forEach(error => {
        const li = document.createElement('li');
        li.textContent = error;
        li.style.color = 'red';
        li.style.fontWeight = 'bold';
        errorsList.appendChild(li);
      });
      errorsDiv.appendChild(errorsList);
      itemDiv.appendChild(errorsDiv);
    }

    return itemDiv;
  }

  /**
   * Escape HTML to prevent XSS
   */
  function escapeHtml(text) {
    if (typeof text !== 'string') return text;
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Clear the results display
   */
  function clearResults() {
    const container = document.getElementById('sync-creatives-results-container');
    if (container) {
      container.innerHTML = '';
    }
  }

  function clearError() {
    const errorContainer = document.getElementById('sync-creatives-error');
    if (errorContainer) {
      errorContainer.innerHTML = '';
    }
  }

  /**
   * Process the response data and render results if applicable
   */
  function processSyncCreativesResponse(responseData) {
    console.log('syncCreativesResponse: responseData:', responseData);
    const result = extractResult(responseData);
    const error = extractError(responseData);

    renderError(error);

    if (!result) {
      clearResults();
      return;
    }

    renderResults(result);
  }

  /**
   * Hook into the existing form submission to intercept responses
   */
  function initSyncCreativesResponse() {
    // Only run on sync_creatives page - check URL path as well as form action
    const isSyncCreativesPage = window.location.pathname.includes('sync_creatives');
    const form = document.querySelector('form.js-api-form');

    // Also check if form action contains sync_creatives
    const formActionMatches = form && form.action && form.action.includes('sync_creatives');

    if (!isSyncCreativesPage && !formActionMatches) {
      return;
    }

    // Store original fetch to intercept responses
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      const response = await originalFetch.apply(this, args);

      // Check if this is a sync_creatives API call
      const url = args[0];

      if (typeof url === 'string' && url.includes('sync_creatives')) {
        // Clone the response so we can read it
        const clonedResponse = response.clone();

        try {
          const contentType = clonedResponse.headers.get('content-type') || '';

          if (contentType.includes('application/json')) {
            const data = await clonedResponse.json();
            // Process after a small delay to ensure main.js has rendered
            setTimeout(() => {
              processSyncCreativesResponse(data);
            }, 100);
          }
        } catch (err) {
          console.error('syncCreativesResponse: Error processing response:', err);
        }
      }

      return response;
    };

    // Clear results when form is submitted (before new response)
    if (form) {
      form.addEventListener('submit', () => {
        clearResults();
        clearError();
      });
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSyncCreativesResponse);
  } else {
    initSyncCreativesResponse();
  }
})();
