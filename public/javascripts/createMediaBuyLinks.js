/**
 * createMediaBuyLinks.js
 *
 * Parses create_media_buy responses and generates links to view the created
 * media buy in the UI tool. Displays links above the Request/Response Trace section.
 */
(function() {
  'use strict';

  function getAdcpUiBaseUrl() {
    let raw = '';
    try {
      const cfgScript = document.getElementById('create-media-buy-links-script');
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
   * Extract media_buy_id from the response, handling both SSE and non-SSE formats
   *
   * SSE format: result.structuredContent.media_buy_id
   * Non-SSE format: result.media_buy_id
   *
   * The server may wrap the response: {error, status, events, raw, trace}
   * The actual JSON-RPC response is inside events array
   */
  function extractMediaBuyId(responseData) {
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

          // Non-SSE format: result.media_buy_id directly
          if (event.result.media_buy_id) {
            return event.result.media_buy_id;
          }

          // SSE format: result.structuredContent.media_buy_id
          if (event.result.structuredContent &&
              event.result.structuredContent.media_buy_id) {
            return event.result.structuredContent.media_buy_id;
          }
        }
      }
    }

    // Direct format (non-wrapped): result.media_buy_id directly
    if (responseData.result && responseData.result.media_buy_id) {
      return responseData.result.media_buy_id;
    }

    // Direct SSE format: result.structuredContent.media_buy_id
    if (responseData.result &&
        responseData.result.structuredContent &&
        responseData.result.structuredContent.media_buy_id) {
      return responseData.result.structuredContent.media_buy_id;
    }

    // Check if there's an error in result
    if (responseData.result && responseData.result.isError) {
      return null;
    }

    return null;
  }

  /**
   * Extract packages[0].package_id from the response, handling both SSE and non-SSE formats
   *
   * SSE format: result.structuredContent.packages[0].package_id
   * Non-SSE format: result.packages[0].package_id
   *
   * The server may wrap the response: {error, status, events, raw, trace}
   * The actual JSON-RPC response is inside events array
   */
  function extractFirstPackageId(responseData) {
    if (!responseData) return null;

    // Check for error in wrapper
    if (responseData.error === true) {
      return null;
    }

    // The server wraps the response - look for events array first
    if (Array.isArray(responseData.events)) {
      // Find the JSON-RPC response in events (usually the last one with result containing packages)
      for (let i = responseData.events.length - 1; i >= 0; i--) {
        const event = responseData.events[i];

        if (event && event.result) {
          // Check for isError flag
          if (event.isError === true || event.result.isError === true) {
            return null;
          }

          // Non-SSE format: result.packages[0].package_id directly
          if (event.result.packages?.[0]?.package_id) {
            return event.result.packages[0].package_id;
          }

          // SSE format: result.structuredContent.packages[0].package_id
          if (event.result.structuredContent?.packages?.[0]?.package_id) {
            return event.result.structuredContent.packages[0].package_id;
          }
        }
      }
    }

    // Direct format (non-wrapped): result.packages[0].package_id directly
    if (responseData.result?.packages?.[0]?.package_id) {
      return responseData.result.packages[0].package_id;
    }

    // Direct SSE format: result.structuredContent.packages[0].package_id
    if (responseData.result?.structuredContent?.packages?.[0]?.package_id) {
      return responseData.result.structuredContent.packages[0].package_id;
    }

    // Check if there's an error in result
    if (responseData.result && responseData.result.isError) {
      return null;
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

    return null;
  }

  /**
   * Render the links container
   */
  function renderLinksContainer() {
    // Check if container already exists
    let container = document.getElementById('media-buy-links-container');
    if (container) {
      container.innerHTML = '';
      return container;
    }

    // Create new container
    container = document.createElement('section');
    container.id = 'media-buy-links-container';
    container.className = 'media-buy-links mt-4 mb-4';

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
   * Render the links for the media buy
   */
  function renderLinks(mediaBuyId, firstPackageId) {
    const container = renderLinksContainer();

    if (!mediaBuyId) {
      container.innerHTML = '';
      return;
    }

    // Create header
    const header = document.createElement('h3');
    header.className = 'h6 mb-3';
    header.textContent = 'Media Buy Links';
    container.appendChild(header);

    // Create alert/card with the link
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-success border-2';
    alertDiv.setAttribute('role', 'alert');

    const linkContainer = document.createElement('div');
    linkContainer.className = 'd-flex flex-column gap-2';

    // Create the link to view the media buy task
    const link = document.createElement('a');
    link.href = `${getAdcpUiBaseUrl()}/tasks/${mediaBuyId}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'btn btn-primary';
    link.innerHTML = '<i class="bi bi-box-arrow-up-right me-2"></i>See the Media Buy "Task" in the UI tool';

    // Also show the media_buy_id for reference
    const idDisplay = document.createElement('div');
    idDisplay.className = 'small text-muted mt-2';
    idDisplay.innerHTML = `<strong>media_buy_id:</strong> <code>${mediaBuyId}</code>`;

    linkContainer.appendChild(link);
    linkContainer.appendChild(idDisplay);
    alertDiv.appendChild(linkContainer);
    container.appendChild(alertDiv);

    // Add the sync_creatives guidance card
    renderSyncCreativesGuidance(container, firstPackageId);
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
    header.textContent = 'Create Media Buy Error';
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
   * Render the sync_creatives guidance card
   */
  function renderSyncCreativesGuidance(container, firstPackageId) {
    // Create the card
    const card = document.createElement('div');
    card.className = 'card mt-4';
    card.id = 'sync-creatives-guidance';

    const cardBody = document.createElement('div');
    cardBody.className = 'card-body';

    // Card title
    const cardTitle = document.createElement('h5');
    cardTitle.className = 'card-title';
    cardTitle.textContent = 'Next Step: Upload & Assign Creatives';
    cardBody.appendChild(cardTitle);

    // Intro text
    const introText = document.createElement('p');
    introText.className = 'card-text';
    introText.textContent = 'To upload & assign creatives in a sync_creatives call, you use the "package_id" values returned here. Each Package contains one Product, and that Product specifies the list of creative_formats it supports. Format your sync_creatives payload like this:';
    cardBody.appendChild(introText);

    // JSON example
    const syncCreativesPayload = {
      "jsonrpc": "2.0",
      "id": "sync_creatives-866d7999",
      "method": "tools/call",
      "params": {
        "name": "sync_creatives",
        "arguments": {
          "creatives": [
            {
              "creative_id": "oz12345",
              "name": "Your name for this creative",
              "format_id": {
                "agent_url": "https://creative.adcontextprotocol.org",
                "id": "video_1920x1080"
              },
              "assets": {
                "main_video": {
                  "url": "https://cdn.example.com/hero-video-999.mp4",
                  "width": 1920,
                  "height": 1080,
                  "duration_ms": 30000
                },
                "click_url": {
                  "url": "https://www.somesitexyz.com/999handler"
                }
              }
            }
          ],
          "assignments": {
            "oz12345": [firstPackageId]
          }
        }
      }
    };

    const preElement = document.createElement('pre');
    preElement.className = 'border rounded p-3 bg-light';
    preElement.style.maxHeight = '400px';
    preElement.style.overflow = 'auto';

    const codeElement = document.createElement('code');
    const payloadJson = JSON.stringify(syncCreativesPayload, null, 2);
    codeElement.textContent = payloadJson;
    preElement.appendChild(codeElement);
    cardBody.appendChild(preElement);

    // Copy button for the payload
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'btn btn-outline-secondary btn-sm mt-2';
    copyButton.innerHTML = '<i class="bi bi-clipboard me-1"></i>Copy Payload';
    copyButton.addEventListener('click', () => {
      navigator.clipboard.writeText(payloadJson).then(() => {
        const originalText = copyButton.innerHTML;
        copyButton.innerHTML = '<i class="bi bi-check me-1"></i>Copied!';
        copyButton.classList.remove('btn-outline-secondary');
        copyButton.classList.add('btn-success');
        setTimeout(() => {
          copyButton.innerHTML = originalText;
          copyButton.classList.remove('btn-success');
          copyButton.classList.add('btn-outline-secondary');
        }, 2000);
      }).catch(err => {
        console.error('Failed to copy payload:', err);
        alert('Failed to copy to clipboard');
      });
    });
    cardBody.appendChild(copyButton);

    // Notes section
    const notesHeader = document.createElement('h6');
    notesHeader.className = 'mt-3';
    notesHeader.textContent = 'NOTES:';
    cardBody.appendChild(notesHeader);

    const notesList = document.createElement('ul');
    notesList.className = 'mb-3';

    const notes = [
      'creative_id must be unique',
      'assignments keys are the creative_ids you used',
      "assignments values are an array of 'package_id's returned from the create_media_buy call",
      'assignments can be done separately if you like - just send "creatives": [] ("creatives" is a required key for this tool) - this will replace all previous assignments for that creative_id.'
    ];

    notes.forEach(note => {
      const li = document.createElement('li');
      li.textContent = note;
      notesList.appendChild(li);
    });
    const li = document.createElement('li');
    li.textContent = '*** NOTE THAT this payload may not work, if the Product contained in the Package ID: "' + firstPackageId + '" does not support this creative format. Check the Product, see what format_ids it supports then call list_creative_formats to see what assets are required ***';
    li.style.color = 'red';
    notesList.appendChild(li);
    cardBody.appendChild(notesList);

    // Format ID section
    const formatIdHeader = document.createElement('h6');
    formatIdHeader.className = 'mt-3';
    formatIdHeader.textContent = "Format ID's are objects like this:";
    cardBody.appendChild(formatIdHeader);

    const formatIdExample = {
      "format_id": {
        "agent_url": "https://creative.adcontextprotocol.org",
        "id": "video_1920x1080"
      }
    };

    const formatIdPre = document.createElement('pre');
    formatIdPre.className = 'border rounded p-3 bg-light';

    const formatIdCode = document.createElement('code');
    formatIdCode.textContent = JSON.stringify(formatIdExample, null, 2);
    formatIdPre.appendChild(formatIdCode);
    cardBody.appendChild(formatIdPre);

    // Link to list_creative_formats
    const formatIdText = document.createElement('p');
    formatIdText.className = 'card-text';
    formatIdText.innerHTML = 'and you can find them listed in the <a href="list_creative_formats">\'list_creative_formats\'</a> tool response.';
    cardBody.appendChild(formatIdText);

    // Final guidance
    const finalText = document.createElement('p');
    finalText.className = 'card-text';
    finalText.innerHTML = 'Each Product will list the set of <code>creative_formats</code> it supports, so choose whichever one you want from the <code>get_products</code> response and make sure you attach the correct set of <code>assets</code> for that <code>format_id</code> (some are marked as <code>"required": true</code>).';
    cardBody.appendChild(finalText);

    card.appendChild(cardBody);
    container.appendChild(card);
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
  function processCreateMediaBuyResponse(responseData) {
    console.log('createMediaBuyLinks: responseData:', responseData);
    const error = extractError(responseData);
    if (error) {
      renderError(error);
      return;
    }
    const mediaBuyId = extractMediaBuyId(responseData);
    const firstPackageId = extractFirstPackageId(responseData);

    // const firstPackageId =
    //     responseData.events?.[0]?.result?.structuredContent?.packages?.[0]?.package_id ||
    //     responseData.events?.[0]?.result?.packages?.[0]?.package_id;

    if (!mediaBuyId) {
      clearLinks();
      return;
    }

    renderLinks(mediaBuyId, firstPackageId);
  }

  /**
   * Hook into the existing form submission to intercept responses
   */
  function initCreateMediaBuyLinks() {
    // Only run on create_media_buy page - check URL path as well as form action
    const isCreateMediaBuyPage = window.location.pathname.includes('create_media_buy');
    const form = document.querySelector('form.js-api-form');

    // Also check if form action contains create_media_buy
    const formActionMatches = form && form.action && form.action.includes('create_media_buy');

    if (!isCreateMediaBuyPage && !formActionMatches) {
      return;
    }

    // Store original fetch to intercept responses
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      const response = await originalFetch.apply(this, args);

      // Check if this is a create_media_buy API call
      const url = args[0];

      if (typeof url === 'string' && url.includes('create_media_buy')) {
        // Clone the response so we can read it
        const clonedResponse = response.clone();

        try {
          const contentType = clonedResponse.headers.get('content-type') || '';

          if (contentType.includes('application/json')) {
            const data = await clonedResponse.json();
            // Process after a small delay to ensure main.js has rendered
            setTimeout(() => {
              processCreateMediaBuyResponse(data);
            }, 100);
          }
        } catch (err) {
          console.error('createMediaBuyLinks: Error processing response:', err);
        }
      }

      return response;
    };

    // Clear links when form is submitted (before new response)
    if (form) {
      form.addEventListener('submit', () => {
        clearLinks();
      });
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCreateMediaBuyLinks);
  } else {
    initCreateMediaBuyLinks();
  }
})();
