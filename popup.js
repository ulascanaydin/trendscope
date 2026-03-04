// TrendScope Popup Script
// Handles popup UI interactions and state management

document.addEventListener('DOMContentLoaded', init);

let currentState = 'idle';
let pollInterval = null;

async function init() {
  await loadSettings();
  await updateStatus();
  setupEventListeners();

  // Start polling for status updates when enriching
  startPolling();
}

/**
 * Load settings from storage and populate UI
 */
async function loadSettings() {
  const data = await chrome.storage.local.get(['settings']);
  const settings = data.settings || {
    githubToken: '',
    readmeMaxChars: 3000,
    maxRepos: 25
  };

  document.getElementById('github-token').value = settings.githubToken || '';
  document.getElementById('readme-max').value = settings.readmeMaxChars;
  document.getElementById('readme-max-value').textContent = settings.readmeMaxChars;
  document.getElementById('max-repos').value = settings.maxRepos;
  document.getElementById('max-repos-value').textContent = settings.maxRepos;
}

/**
 * Update UI based on current status from background
 */
async function updateStatus() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
    const { state, repoCount, hasPrompt, promptStats, progress, lastRun, error, period } = response.payload;

    currentState = state;

    const statusText = document.getElementById('status-text');
    const actionsDiv = document.getElementById('actions');
    const progressContainer = document.getElementById('progress-container');
    const lastRunEl = document.getElementById('last-run');

    // Update last run
    if (lastRun) {
      const date = new Date(lastRun);
      lastRunEl.textContent = `Last run: ${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
    } else {
      lastRunEl.textContent = 'Never run';
    }

    // Hide progress by default
    progressContainer.classList.add('hidden');

    // Clear actions
    actionsDiv.innerHTML = '';

    switch (state) {
      case 'idle':
        statusText.innerHTML = 'Navigate to <a href="https://github.com/trending" target="_blank" style="color: #60a5fa;">github.com/trending</a> and click the floating button';
        break;

      case 'scraped':
        statusText.innerHTML = `<span style="color: #22c55e;">&#10003;</span> ${repoCount} repos found (${period})`;
        actionsDiv.innerHTML = `
          <button id="btn-enrich" class="btn btn-primary">Fetch READMEs</button>
        `;
        document.getElementById('btn-enrich').addEventListener('click', startEnrichment);
        break;

      case 'enriching':
        if (progress) {
          statusText.innerHTML = `Fetching READMEs... ${progress.current}/${progress.total}<br><span style="color: #94a3b8; font-size: 12px;">${progress.currentRepo}</span>`;
          progressContainer.classList.remove('hidden');
          const percent = (progress.current / progress.total) * 100;
          document.getElementById('progress-fill').style.width = `${percent}%`;
          document.getElementById('progress-text').textContent = `${progress.current} of ${progress.total} repos`;
        } else {
          statusText.textContent = 'Fetching READMEs...';
        }
        // No buttons during enrichment
        break;

      case 'ready':
        const tokens = promptStats ? Math.round(promptStats.estimatedTokens / 1000) : '?';
        const truncated = promptStats?.truncatedCount || 0;
        statusText.innerHTML = `<span style="color: #22c55e;">&#10003;</span> Ready! ${repoCount} repos analyzed<br><span style="color: #94a3b8; font-size: 12px;">~${tokens}K tokens${truncated > 0 ? ` • ${truncated} READMEs truncated` : ''}</span>`;
        actionsDiv.innerHTML = `
          <button id="btn-copy" class="btn btn-primary">Copy Prompt</button>
          <div class="btn-row">
            <button id="btn-claude" class="btn btn-secondary">Open in Claude</button>
            <button id="btn-view" class="btn btn-secondary">View Data</button>
          </div>
        `;
        document.getElementById('btn-copy').addEventListener('click', copyPrompt);
        document.getElementById('btn-claude').addEventListener('click', openInClaude);
        document.getElementById('btn-view').addEventListener('click', viewData);
        break;

      case 'error':
        statusText.innerHTML = `<span style="color: #ef4444;">&#9888;</span> ${error || 'An error occurred'}`;
        actionsDiv.innerHTML = `
          <button id="btn-retry" class="btn btn-secondary">Retry</button>
        `;
        document.getElementById('btn-retry').addEventListener('click', retry);
        break;

      default:
        statusText.textContent = 'Unknown state';
    }
  } catch (err) {
    console.error('TrendScope: Status update error:', err);
    document.getElementById('status-text').textContent = 'Error communicating with extension';
  }
}

/**
 * Setup event listeners for settings and controls
 */
function setupEventListeners() {
  // Settings toggle
  document.getElementById('settings-btn').addEventListener('click', () => {
    document.getElementById('settings-panel').classList.toggle('hidden');
  });

  // README max chars slider
  document.getElementById('readme-max').addEventListener('input', (e) => {
    document.getElementById('readme-max-value').textContent = e.target.value;
    saveSettings();
  });

  // Max repos slider
  document.getElementById('max-repos').addEventListener('input', (e) => {
    document.getElementById('max-repos-value').textContent = e.target.value;
    saveSettings();
  });

  // GitHub token
  document.getElementById('github-token').addEventListener('change', saveSettings);

  // Clear data button
  document.getElementById('clear-data').addEventListener('click', clearData);

  // Listen for storage changes to update UI reactively
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local') {
      if (changes.state || changes.enrichmentProgress || changes.repos || changes.prompt) {
        updateStatus();
      }
    }
  });
}

/**
 * Start polling for status updates
 */
function startPolling() {
  // Poll every 500ms when enriching
  if (pollInterval) clearInterval(pollInterval);

  pollInterval = setInterval(async () => {
    if (currentState === 'enriching') {
      await updateStatus();
    }
  }, 500);
}

/**
 * Save settings to storage
 */
async function saveSettings() {
  const settings = {
    githubToken: document.getElementById('github-token').value.trim(),
    readmeMaxChars: parseInt(document.getElementById('readme-max').value),
    maxRepos: parseInt(document.getElementById('max-repos').value)
  };
  await chrome.storage.local.set({ settings });
}

/**
 * Start README enrichment
 */
async function startEnrichment() {
  try {
    await chrome.runtime.sendMessage({ type: 'START_ENRICHMENT' });
    await updateStatus();
  } catch (err) {
    console.error('TrendScope: Start enrichment error:', err);
    showToast('Failed to start enrichment');
  }
}

/**
 * Copy prompt to clipboard
 */
async function copyPrompt() {
  try {
    const data = await chrome.storage.local.get(['prompt']);
    if (data.prompt) {
      await navigator.clipboard.writeText(data.prompt);
      showToast('Prompt copied to clipboard!');
    } else {
      showToast('No prompt available');
    }
  } catch (err) {
    console.error('TrendScope: Copy error:', err);
    showToast('Failed to copy prompt');
  }
}

/**
 * Open Claude.ai and copy prompt
 */
async function openInClaude() {
  try {
    const data = await chrome.storage.local.get(['prompt']);
    if (data.prompt) {
      await navigator.clipboard.writeText(data.prompt);
      chrome.tabs.create({ url: 'https://claude.ai/new' });
      showToast('Prompt copied! Paste it in Claude (Ctrl+V)');
    } else {
      showToast('No prompt available');
    }
  } catch (err) {
    console.error('TrendScope: Open Claude error:', err);
    showToast('Failed to open Claude');
  }
}

/**
 * Open results page in new tab
 */
function viewData() {
  chrome.tabs.create({ url: chrome.runtime.getURL('results.html') });
}

/**
 * Retry after error - go back to scraped state if we have repos
 */
async function retry() {
  const data = await chrome.storage.local.get(['repos']);
  if (data.repos && data.repos.length > 0) {
    await chrome.storage.local.set({ state: 'scraped', error: null });
    await updateStatus();
  } else {
    await chrome.storage.local.set({ state: 'idle', error: null });
    await updateStatus();
  }
}

/**
 * Clear all cached data
 */
async function clearData() {
  await chrome.storage.local.remove([
    'repos',
    'prompt',
    'promptStats',
    'lastRun',
    'state',
    'enrichmentProgress',
    'error',
    'trendingPeriod'
  ]);
  showToast('Data cleared');
  await updateStatus();
}

/**
 * Show toast notification
 */
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}
