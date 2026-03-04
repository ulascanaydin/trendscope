# TrendScope Maintenance Guide

## Overview
TrendScope is a Chrome Extension (Manifest V3) that scrapes GitHub's trending page, fetches READMEs via GitHub API, and generates business analysis prompts for Claude.ai.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Chrome Extension                      │
│                                                          │
│  ┌──────────────┐   messages   ┌──────────────────────┐ │
│  │ content.js   │────────────▶│ background.js         │ │
│  │ Scrapes DOM  │◀────────────│ Service Worker        │ │
│  │ Injects FAB  │   response  │ Fetches READMEs       │ │
│  └──────────────┘             └───────────┬───────────┘ │
│                                           │              │
│  ┌──────────────┐             ┌───────────▼───────────┐ │
│  │ popup.*      │◀───────────▶│ chrome.storage.local  │ │
│  │ Extension UI │  read/write │ repos[], prompt, etc  │ │
│  └──────────────┘             └───────────────────────┘ │
│                                                          │
│  ┌──────────────┐                                       │
│  │ results.*    │  Full-page data viewer                │
│  └──────────────┘                                       │
└─────────────────────────────────────────────────────────┘
```

## File Structure

| File | Purpose |
|------|---------|
| `manifest.json` | Extension manifest (V3) - permissions, scripts, icons |
| `background.js` | Service worker - API calls, storage, orchestration |
| `content.js` | DOM scraping on github.com/trending, floating button |
| `popup.html/js/css` | Extension popup UI |
| `results.html/js/css` | Full-page results viewer |
| `prompt-builder.js` | Pure function to generate Claude prompt |
| `icons/` | Extension icons (16, 48, 128px) |

## Common Maintenance Tasks

### GitHub DOM Changes
If GitHub changes their trending page structure:

1. Open `github.com/trending` in DevTools
2. Inspect the repo rows - look for the container element
3. Update selectors in `content.js`:
   - `scrapeRepos()` - main row selector (currently `article.Box-row`)
   - `extractRepoData()` - repo link selector
   - `extractDescription()` - description paragraph
   - `extractLanguage()` - language span
   - `extractTotalStars()` - stargazers link
   - `extractPeriodStars()` - "stars this week" text
   - `extractForks()` - forks link

### GitHub API Changes
If GitHub changes their API:

1. Check `background.js`:
   - `fetchRepoMetadata()` - endpoint: `/repos/{owner}/{name}`
   - `fetchReadme()` - endpoint: `/repos/{owner}/{name}/readme`
2. Update field mappings if response structure changes

### Prompt Template Changes
To modify the analysis prompt:

1. Edit `prompt-builder.js`
2. The `buildPrompt()` function contains the full template
3. Repo data is inserted in the `repoSections` variable

### Adding New Settings
1. Add to `popup.html` in the settings panel
2. Add default value in `popup.js` `loadSettings()`
3. Add save logic in `popup.js` `saveSettings()`
4. Read in `background.js` `getSettings()`

## State Machine

```
idle → scraped → enriching → ready
                    ↓
                  error
```

States stored in `chrome.storage.local.state`

## Rate Limits

- **Without token**: 60 requests/hour
- **With token**: 5000 requests/hour
- Each repo = 2 API calls (metadata + README)
- 1 second delay between repos to be safe

## Debugging

### Check extension status
```
chrome://extensions/ → TrendScope → "Errors" button
```

### Background script console
```
chrome://extensions/ → TrendScope → "service worker" link
```

### Content script console
```
github.com/trending → F12 → Console
```

### Storage contents
```javascript
// In background service worker console:
chrome.storage.local.get(null, console.log)
```

## Known Issues & Bug Fixes

### Fixed Issues

1. **Stale prompt bug (Feb 2026)**: Second scrape didn't update prompt. Fixed by clearing `prompt`, `promptStats`, `enrichmentProgress` in `handleReposScraped()`.

2. **Extension context invalidated (Feb 2026)**: `chrome.runtime.sendMessage` failed after extension reload. Fixed by checking `chrome.runtime` exists before messaging in content.js.

### Current Limitations

1. **Page refresh required**: If extension reloads while github.com/trending is open, user must refresh the page. Shows alert with instructions.

2. **Rate limiting**: Without token, limited to 60 requests/hour. Shows error and saves partial progress.

3. **Large READMEs**: Auto-truncated to prevent token overflow. Threshold configurable in settings.

## Testing Checklist

- [ ] Extension loads without errors
- [ ] Floating button appears on github.com/trending
- [ ] Scraping captures all visible repos
- [ ] README fetching completes with progress
- [ ] Prompt copies to clipboard
- [ ] "Open in Claude" opens new tab
- [ ] Results page displays all data
- [ ] Settings persist across sessions
- [ ] Error states show appropriate messages
- [ ] Works after extension reload + page refresh
