// Initialize arguments if not present
chrome.storage.local.get(['arguments', 'udmEnabled']).then((result) => {
  if (!result.arguments) {
    chrome.storage.local.set({ arguments: [] });
  }
  if (result.udmEnabled === undefined) {
    chrome.storage.local.set({ udmEnabled: false });
  }
});

// Track processed requests to prevent loops
const processedRequests = new Set();

chrome.webRequest.onBeforeRequest.addListener(
  function (details) {
    // Only process main_frame to avoid subresources triggering redirects
    if (details.type !== 'main_frame') return;

    // Prevent processing the same request multiple times
    if (processedRequests.has(details.requestId)) {
      return;
    }

    chrome.storage.local.get(['arguments', 'udmEnabled']).then((result) => {
      const args = result.arguments || [];
      const enabledArgs = args.filter(arg => arg.enabled);
      const udmEnabled = result.udmEnabled || false;

      // Parse the URL to get the search parameters
      const url = new URL(details.url);
      const searchParams = new URLSearchParams(url.search);

      // Get the current query
      const query = searchParams.get('q');
      if (!query) return;

      // Check if this URL has already been modified by our extension
      // Look for our custom parameter or check if it's a redirect
      const hasUdmParam = searchParams.has('udm');
      const isRedirect = searchParams.has('redirect');
      const isModified = searchParams.has('_modified');

      // Don't modify URLs that already have our parameters or are redirects or we just modified
      if (hasUdmParam || isRedirect || isModified) {
        return;
      }

      let hasChanges = false;

      // Handle search arguments
      if (enabledArgs.length > 0) {
        // Split args into query additions and URL parameters
        const queryArgs = [];
        const urlArgs = [];

        enabledArgs.forEach(arg => {
          if (arg.text.startsWith('&')) {
            urlArgs.push(arg.text);
          } else {
            queryArgs.push(arg.text);
          }
        });

        // 1. Handle Query Arguments (append to 'q')
        const newQueryArgs = queryArgs.filter(argText => !query.includes(argText));
        if (newQueryArgs.length > 0) {
          const newQuery = query + ' ' + newQueryArgs.join(' ');
          searchParams.set('q', newQuery);
          hasChanges = true;
        }

        // 2. Handle URL Parameters (e.g. &lr=lang_ca)
        urlArgs.forEach(urlArg => {
          // Remove leading & if present (it should be, based on check)
          const paramString = urlArg.startsWith('&') ? urlArg.substring(1) : urlArg;

          // Split by first = to get key and value
          const splitIndex = paramString.indexOf('=');
          if (splitIndex !== -1) {
            const key = paramString.substring(0, splitIndex);
            const value = paramString.substring(splitIndex + 1);

            // Set if not already present or force overwrite? 
            // Let's check if it exists to avoid overwriting user manual params unless strictly desired.
            // But usually extension args should take precedence or at least be ensured.
            // For now, let's set it.
            if (searchParams.get(key) !== value) {
              searchParams.set(key, value);
              hasChanges = true;
            }
          }
        });
      }

      // Handle udm parameter
      if (udmEnabled) {
        searchParams.set('udm', '14');
        hasChanges = true;
      }

      if (!hasChanges) {
        return;
      }

      // Mark this request as processed
      processedRequests.add(details.requestId);

      // Add a flag to indicate this URL was modified by our extension
      searchParams.set('_modified', '1');

      // Construct the new URL
      url.search = searchParams.toString();

      // Clean up processed requests after a delay
      setTimeout(() => {
        processedRequests.delete(details.requestId);
      }, 5000);

      // Update the tab to the modified URL (non-blocking redirect)
      if (details.tabId !== -1) {
        chrome.tabs.update(details.tabId, { url: url.toString() });
      }
    });
  },
  {
    urls: [
      "*://*.google.com/search*"
    ]
  }
); 