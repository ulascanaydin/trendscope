// TrendScope Prompt Builder
// Pure function that transforms enriched repos into the analysis prompt

/**
 * Build the analysis prompt from enriched repos
 * @param {Array} repos - Array of enriched repo objects
 * @param {string} period - Trending period (daily, weekly, monthly)
 * @returns {Object} - { prompt: string, stats: { repoCount, estimatedTokens, truncatedCount } }
 */
function buildPrompt(repos, period) {
  const date = new Date().toISOString().split('T')[0];
  const periodLabel = period === 'daily' ? 'today' : period === 'monthly' ? 'this month' : 'this week';

  // Count truncated READMEs
  const truncatedCount = repos.filter(r => r.readmeStatus === 'truncated').length;

  // Build header
  const header = `You are a technical business analyst who evaluates open source projects
for commercial opportunities. You combine deep technical understanding
with practical business sense. You are direct, specific, and allergic
to generic insights.

Below are this week's trending GitHub repositories (${period} view, ${date}).
For EACH repository, produce a structured analysis. After all individual
analyses, provide a Weekly Synthesis.

---

## Per-Repository Analysis Template

### 1. What This Actually Does
2-3 sentences, plain English. Describe actual functionality, not marketing
copy from the README. Assume reader is technical but unfamiliar with
this domain.

### 2. Why It's Trending
What specifically explains the sudden interest? Pick the most likely:
- Solves a newly emergent problem (what changed in the ecosystem?)
- Significantly better than existing solutions (what's the delta?)
- Good timing (regulatory shift, market event, tech enablement?)
- Viral mechanics (HN front page, influencer, conference launch?)
- Genuinely novel technical approach
Be specific. "It's useful" is not an answer.

### 3. Business Opportunities

**3A — Build Something Similar (Commercial Version)**
- SaaS potential: Would users pay to not self-host?
- Vertical play: Which specific industry pays premium for a tailored version?
- Enterprise gap: What would F500 need? (SSO, audit, compliance, SLAs, support)
- If weak opportunity, say so and why.

**3B — Build On Top Of This**
- What products become possible/easier because this exists?
- What tedious problem does this solve that unlocks building something else?
- Could this be a key component in a larger product?

**3C — Market Signal**
- What pain point does this project's popularity validate?
- What adjacent problems exist for the same audience?
- Where is the market heading based on this signal?

### 4. Competitive Landscape
- Direct alternatives (open source AND commercial)
- Why this one is winning — moat, if any
- Vulnerability — what could displace it? (cloud provider builds it in, etc.)

### 5. Hype Check (1-5)
1 = Genuine breakthrough, under-hyped
2 = Solid innovation, deserves attention
3 = Good execution of known ideas (most projects are here)
4 = Incremental, hype exceeds substance
5 = Mostly marketing
One sentence justification.

### 6. Verdict
"Interesting if you're building _____ or care about _____."

---

## Weekly Synthesis (after all repos)

### Top 3 Opportunities
Rank the three most compelling business opportunities across all repos.
For each: what is it, why now, and what's the first validation step.

### Emerging Themes
Patterns across this week's trending repos. What does the collective
signal say about where developer/market attention is shifting?

### Sleeper Pick
Which repo is most underrated or has hidden potential not obvious
from its star count?

### Quick Hits
For any repos that don't warrant deep analysis (forks, incremental
updates, seasonal repos), list them with a one-line summary of why
they're skippable.

---

## REPOSITORY DATA

`;

  // Build repo sections
  const repoSections = repos.map((repo, index) => {
    const topics = repo.topics?.length > 0 ? repo.topics.join(', ') : 'None';

    return `### Repo ${index + 1}: ${repo.fullName}
- **URL:** ${repo.url}
- **Language:** ${repo.language || 'Unknown'}
- **Stars ${periodLabel}:** ${formatNumber(repo.starsThisWeek)} | **Total:** ${formatNumber(repo.starsTotal)}
- **Forks:** ${formatNumber(repo.forks)} | **Open Issues:** ${formatNumber(repo.openIssues)}
- **Topics:** ${topics}
- **License:** ${repo.license || 'Unknown'}
- **Created:** ${repo.createdAt || 'Unknown'}
- **Description:** ${repo.description || 'No description'}

<readme>
${repo.readme || 'README unavailable'}
</readme>

---
`;
  }).join('\n');

  const prompt = header + repoSections;
  const estimatedTokens = Math.round(prompt.length / 4);

  return {
    prompt,
    stats: {
      repoCount: repos.length,
      estimatedTokens,
      truncatedCount
    }
  };
}

/**
 * Format number with K/M suffix
 */
function formatNumber(num) {
  if (num == null) return 'N/A';
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

// Export for use in background.js (service worker)
if (typeof globalThis !== 'undefined') {
  globalThis.buildPrompt = buildPrompt;
}
