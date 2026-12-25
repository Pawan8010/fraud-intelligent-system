const $ = (selector, context = document) => context.querySelector(selector);
const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];
const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const percent = value => `${Math.round((Number(value) || 0) * 100)}%`;
const formatNumber = value => new Intl.NumberFormat().format(Number(value) || 0);

const demoSummary = {
  total_transactions: 24819,
  total_fraud_decisions: 1384,
  total_case_reviews: 217,
  decision_distribution: { BLOCK: 386, REVIEW: 217, APPROVE: 781 },
  top_fraud_patterns: [
    { pattern: 'card_testing', count: 143 },
    { pattern: 'account_takeover', count: 96 },
    { pattern: 'vpn_bot_fraud', count: 71 },
    { pattern: 'merchant_abuse', count: 44 }
  ]
};

const demoDecisions = [
  ['TXN-93F7A21', .91, .98, 'card_testing', 'BLOCK', -2],
  ['TXN-11C8D40', .74, .84, 'account_takeover', 'REVIEW', -5],
  ['TXN-68A2B19', .08, .94, 'normal_activity', 'APPROVE', -8],
  ['TXN-42E9C17', .87, .93, 'vpn_bot_fraud', 'BLOCK', -12],
  ['TXN-70B4F26', .41, .67, 'merchant_abuse', 'REVIEW', -16],
  ['TXN-28D5A03', .05, .97, 'normal_activity', 'APPROVE', -21]
].map(([transaction_id, ml_score, llm_confidence, fraud_pattern, decision, minutes]) => ({
  transaction_id, ml_score, llm_confidence, fraud_pattern, decision,
  decided_at: new Date(Date.now() + minutes * 60000).toISOString()
}));

function showToast(message) {
  const toast = $('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
}

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  if (!response.ok) {
    let detail = 'Request failed';
    try { detail = (await response.json()).detail || detail; } catch { /* non-JSON error */ }
    throw new Error(detail);
  }
  return response.json();
}

if ($('#year')) $('#year').textContent = new Date().getFullYear();

const landingMenuButton = $('#landing-menu-button');
if (landingMenuButton) {
  const landingNav = $('#landing-nav');
  const closeLandingMenu = () => {
    landingNav.classList.remove('open');
    landingMenuButton.setAttribute('aria-expanded', 'false');
  };
  landingMenuButton.addEventListener('click', () => {
    const open = landingNav.classList.toggle('open');
    landingMenuButton.setAttribute('aria-expanded', String(open));
  });
  $$('a', landingNav).forEach(link => link.addEventListener('click', closeLandingMenu));
  window.addEventListener('keydown', event => { if (event.key === 'Escape') closeLandingMenu(); });
}

if (document.body.classList.contains('console')) {
  const state = { health: { api: false, analytics: false }, mode: 'demo', loading: false };
  const views = ['overview', 'analyze', 'investigate', 'architecture'];

  function navigate(view) {
    if (!views.includes(view)) view = 'overview';
    $$('.view').forEach(element => element.classList.toggle('active', element.id === `view-${view}`));
    $$('[data-view]').forEach(element => element.classList.toggle('active', element.dataset.view === view));
    $('#view-title').textContent = view[0].toUpperCase() + view.slice(1);
    $('#sidebar').classList.remove('open');
    $('#sidebar-scrim').classList.remove('show');
    $('#menu-button').setAttribute('aria-expanded', 'false');
    document.title = `${$('#view-title').textContent} — SentinelFlow`;
    if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  }

  $$('[data-view]').forEach(element => element.addEventListener('click', event => {
    event.preventDefault();
    navigate(element.dataset.view);
  }));
  window.addEventListener('hashchange', () => navigate(location.hash.slice(1)));
  navigate(location.hash.slice(1) || 'overview');
  function setSidebar(open) {
    $('#sidebar').classList.toggle('open', open);
    $('#sidebar-scrim').classList.toggle('show', open);
    $('#menu-button').setAttribute('aria-expanded', String(open));
  }
  $('#menu-button').addEventListener('click', () => setSidebar(!$('#sidebar').classList.contains('open')));
  $('#sidebar-scrim').addEventListener('click', () => setSidebar(false));
  window.addEventListener('keydown', event => { if (event.key === 'Escape') setSidebar(false); });
  $('#day-part').textContent = new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening';

  function setServiceHealth(id, healthy, readyText) {
    $(`#health-${id}`).className = healthy ? 'ok' : 'bad';
    $(`#health-${id}-text`).textContent = healthy ? readyText : 'Offline';
  }

  function setDataMode(mode) {
    state.mode = mode;
    const pill = $('#data-mode');
    pill.className = `mode-pill ${mode}`;
    pill.textContent = mode === 'live' ? 'Live data' : 'Demo data';
  }

  async function loadDashboard() {
    if (state.loading) return;
    state.loading = true;
    $('#refresh-button').disabled = true;
    try {
      const [api, analytics, summary, decisions] = await Promise.allSettled([
        fetchJSON('api/health'),
        fetchJSON('analytics/health'),
        fetchJSON('analytics/stats/summary'),
        fetchJSON('analytics/fraud-decisions/recent?limit=12')
      ]);

    state.health.api = api.status === 'fulfilled';
    state.health.analytics = analytics.status === 'fulfilled';
    setServiceHealth('api', state.health.api, 'Ready');
    setServiceHealth('analytics', state.health.analytics, 'Connected');

    const fullyOnline = state.health.api && state.health.analytics;
    const hasLiveData = summary.status === 'fulfilled' && decisions.status === 'fulfilled';
    setDataMode(hasLiveData ? 'live' : 'demo');
    $('#global-status').className = fullyOnline ? 'ok' : 'bad';
    $('#global-status-text').textContent = fullyOnline ? 'All services operational' : 'Demo mode · services offline';
    $('#kpi-health').textContent = fullyOnline ? 'Operational' : 'Preview mode';
    $('#kpi-health-detail').textContent = fullyOnline ? '2 of 2 services online' : 'Connect Docker for live data';

    renderSummary(summary.status === 'fulfilled' ? summary.value : demoSummary);
    renderDecisions(decisions.status === 'fulfilled' ? decisions.value : demoDecisions);
    $('#last-sync').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const notice = $('#data-notice');
      notice.className = `data-notice ${hasLiveData ? 'live' : 'demo'}`;
      notice.innerHTML = hasLiveData
        ? '<strong>Live services connected</strong><span>Dashboard decisions and analytics are coming from the running platform.</span>'
        : '<strong>Previewing demo data</strong><span>Start the Docker stack to replace sample decisions with live platform results.</span>';
    } finally {
      state.loading = false;
      $('#refresh-button').disabled = false;
    }
  }

  function renderSummary(data) {
    $('#kpi-transactions').textContent = formatNumber(data.total_transactions);
    $('#kpi-decisions').textContent = formatNumber(data.total_fraud_decisions);
    $('#kpi-reviews').textContent = formatNumber(data.total_case_reviews);

    const distribution = data.decision_distribution || {};
    const entries = Object.entries(distribution);
    const total = entries.reduce((sum, [, value]) => sum + Number(value), 0);
    const colors = { BLOCK: '#c83c3c', FRAUD: '#c83c3c', REVIEW: '#d18a19', APPROVE: '#18794e', APPROVED: '#18794e' };
    $('#donut-total').textContent = formatNumber(total);
    let cursor = 0;
    const segments = entries.map(([key, value]) => {
      const end = cursor + (Number(value) / Math.max(total, 1)) * 100;
      const segment = `${colors[key.toUpperCase()] || '#718192'} ${cursor}% ${end}%`;
      cursor = end;
      return segment;
    });
    $('#decision-donut').style.background = segments.length ? `conic-gradient(${segments.join(',')})` : '';
    $('#decision-legend').innerHTML = entries.map(([key, value]) => `<div><span><i style="background:${colors[key.toUpperCase()] || '#718192'}"></i>${escapeHtml(key)}</span><b>${formatNumber(value)}</b></div>`).join('');

    const patterns = data.top_fraud_patterns || [];
    const maximum = Math.max(...patterns.map(pattern => pattern.count), 1);
    $('#pattern-list').innerHTML = patterns.length
      ? patterns.map(pattern => `<div><span>${escapeHtml((pattern.pattern || 'unknown').replaceAll('_', ' '))}</span><span class="track"><i style="--width:${(pattern.count / maximum) * 100}%"></i></span><b>${pattern.count}</b></div>`).join('')
      : '<div class="empty-state">No confirmed patterns yet</div>';
  }

  function renderDecisions(rows) {
    $('#decision-rows').innerHTML = rows.length ? rows.map(row => {
      const decision = (row.decision || 'review').toLowerCase();
      const time = row.decided_at ? new Date(row.decided_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';
      return `<tr><td class="mono">${escapeHtml((row.transaction_id || '—').slice(-10))}</td><td>${escapeHtml((row.fraud_pattern || 'unknown').replaceAll('_', ' '))}</td><td><span class="score"><i style="--score:${percent(row.ml_score)}"></i>${percent(row.ml_score)}</span></td><td>${percent(row.llm_confidence)}</td><td><span class="badge ${escapeHtml(decision)}">${escapeHtml(row.decision || 'review')}</span></td><td class="muted">${time}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="empty-state">No decisions have been recorded yet.</td></tr>';
  }

  $('#refresh-button').addEventListener('click', loadDashboard);
  loadDashboard();
  setInterval(loadDashboard, 15000);

  $('#load-example').addEventListener('click', () => {
    const form = $('#analysis-form');
    const example = { customerId: 'CUST-001', amount: 30, merchantId: 'MERCHANT-SUSPICIOUS-7', merchantCategory: 'online_services', location: 'Unknown', velocityCount: 15, averageTransactionAmount: 244, dailySpendingLimit: 2000, primaryLocation: 'Houston', riskLevel: 'HIGH', deviceId: 'BOT-DEVICE-1' };
    Object.entries(example).forEach(([key, value]) => { form.elements[key].value = value; });
    showToast('Card-testing example loaded');
  });

  $('#analysis-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('button[type=submit]', form);
    const result = $('#analysis-result');
    const data = Object.fromEntries(new FormData(form));
    button.disabled = true;
    button.textContent = 'Evaluating payment…';
    result.innerHTML = '<div class="result-placeholder"><span>◌</span><h3>Evaluating payment</h3><p>Combining customer context, model signals, historical cases, and agent reasoning.</p></div>';

    const request = {
      transaction: { transactionId: `TXN-WEB-${Date.now()}`, customerId: data.customerId, amount: Number(data.amount), currency: 'USD', merchantId: data.merchantId, merchantCategory: data.merchantCategory, location: data.location, timestamp: new Date().toISOString(), metadata: { deviceId: data.deviceId, rapidFire: Number(data.velocityCount) >= 3, channel: 'WEB' } },
      customerProfile: { customerId: data.customerId, averageTransactionAmount: Number(data.averageTransactionAmount), dailySpendingLimit: Number(data.dailySpendingLimit), transactionCategories: ['groceries', 'retail'], primaryLocation: data.primaryLocation, riskLevel: data.riskLevel },
      velocityCount: Number(data.velocityCount)
    };

    try {
      renderAnalysis(await fetchJSON('api/analyze', { method: 'POST', body: JSON.stringify(request) }));
    } catch {
      await new Promise(resolve => setTimeout(resolve, 650));
      renderAnalysis(buildDemoDecision(request));
      showToast('Backend offline · showing a transparent demo evaluation');
    } finally {
      button.disabled = false;
      button.innerHTML = 'Run intelligence pipeline <span>→</span>';
    }
  });

  function buildDemoDecision(request) {
    const transaction = request.transaction;
    const profile = request.customerProfile;
    let score = .08;
    const reasons = [];
    if (request.velocityCount >= 3) { score += .38; reasons.push('high transaction velocity'); }
    if (transaction.location.toLowerCase() !== profile.primaryLocation.toLowerCase()) { score += .16; reasons.push('location mismatch'); }
    if (transaction.amount > profile.averageTransactionAmount * 2) { score += .18; reasons.push('amount above customer baseline'); }
    if (/bot|suspicious/i.test(`${transaction.metadata.deviceId} ${transaction.merchantId}`)) { score += .22; reasons.push('automated or suspicious identifiers'); }
    score = Math.min(score, .99);
    const fraudulent = score >= .65;
    const insight = (agentName, riskScore, reasoning) => ({ agentName, riskScore, reasoning });
    return {
      isFraudulent: fraudulent,
      confidenceScore: fraudulent ? score : 1 - score,
      fraudPattern: request.velocityCount >= 5 ? 'card_testing' : fraudulent ? 'anomalous_payment' : 'normal_activity',
      primaryReason: fraudulent ? 'Multiple independent risk signals agree' : 'Payment behavior is consistent with the customer profile',
      detailedExplanation: reasons.length ? `This demo evaluation identified ${reasons.join(', ')}. Connect the Docker stack to run the production XGBoost, RAG, and agent pipeline.` : 'No material deviations from the supplied customer baseline were found. Connect the Docker stack for production scoring.',
      agentInsights: [insight('Behavior analyst', Math.min(score + .02, .99), `Velocity is ${request.velocityCount} transactions in five minutes.`), insight('Geographic analyst', /unknown/i.test(transaction.location) ? .86 : .18, `Transaction location is ${transaction.location}; primary location is ${profile.primaryLocation}.`), insight('Pattern detector', fraudulent ? .91 : .12, fraudulent ? 'Signals resemble an automated payment-testing pattern.' : 'No known attack signature is strongly present.')]
    };
  }

  function renderAnalysis(decision) {
    const fraudulent = Boolean(decision.isFraudulent);
    const insights = decision.agentInsights || [];
    $('#analysis-result').innerHTML = `<div class="result-head ${fraudulent ? '' : 'approved'}"><span class="result-icon">${fraudulent ? '!' : '✓'}</span><h2>${fraudulent ? 'Fraud detected' : 'Transaction approved'}</h2><p class="mono">${escapeHtml((decision.fraudPattern || 'unknown').replaceAll('_', ' '))}</p></div><div class="result-score"><div><span>CONFIDENCE</span><strong>${percent(decision.confidenceScore)}</strong></div><div><span>AGENT INSIGHTS</span><strong>${insights.length}</strong></div></div><div class="explanation"><b>${escapeHtml(decision.primaryReason || 'Decision explanation')}</b><br>${escapeHtml(decision.detailedExplanation || 'No detailed explanation returned.')}</div><div class="insights">${insights.map(insight => `<details><summary>${escapeHtml(insight.agentName || insight.agentType)} · ${percent(insight.riskScore)}</summary><p>${escapeHtml(insight.reasoning || insight.analysis || '')}</p></details>`).join('')}</div>`;
  }

  $('#chat-form').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('#chat-input');
    const question = input.value.trim();
    if (!question) return;
    appendMessage('user', 'You', question);
    input.value = '';
    const pending = appendMessage('assistant', 'Sentinel Assistant', 'Reviewing the system architecture…');
    try {
      const data = await fetchJSON('api/investigation/chat', { method: 'POST', body: JSON.stringify({ question }) });
      $('p', pending).textContent = data.response;
    } catch {
      $('p', pending).textContent = demoChatResponse(question);
    }
  });

  function demoChatResponse(question) {
    const value = question.toLowerCase();
    if (value.includes('rag') || value.includes('histor')) return 'RAG retrieves up to three similar confirmed fraud cases from ChromaDB before the agents reason. Those cases provide institution-specific precedent, including the pattern, similarity, prior confidence, and outcome. This is a local architecture answer; connect the intelligence API for LLM-generated investigation responses.';
    if (value.includes('agent')) return 'Five specialist agents evaluate behavior, attack patterns, financial risk, geography, and timing in parallel. Conditional collaboration rounds follow, then a consensus coordinator produces the final risk score, recommendation, reasoning, and fraud pattern.';
    if (value.includes('kafka') || value.includes('stream')) return 'Kafka Streams maintains five-minute velocity windows and joins each payment with the customer profile. The enriched event crosses into Python for model inference, RAG retrieval, and agent analysis before the decision returns to Java for routing.';
    return 'SentinelFlow combines Kafka streaming context, 19 XGBoost features with SHAP explanations, ChromaDB historical cases, specialist agents, and River online learning. Ask about RAG, agents, Kafka, or the feedback loop for a more specific architecture answer.';
  }

  function appendMessage(type, name, text) {
    const message = document.createElement('div');
    message.className = `message ${type}`;
    message.innerHTML = `<span>${type === 'user' ? 'Y' : 'S'}</span><div><b>${escapeHtml(name)}</b><p>${escapeHtml(text)}</p></div>`;
    $('#chat-messages').append(message);
    $('#chat-messages').scrollTop = $('#chat-messages').scrollHeight;
    return message;
  }
}
