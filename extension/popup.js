const $ = id => document.getElementById(id);
const slider = $('percent'), toggle = $('enabled');
let port, dragging = false;

function showPercent(value) {
  slider.value = value;
  slider.style.setProperty('--fill', `${value}%`);
  $('value').replaceChildren(document.createTextNode(String(value)), Object.assign(document.createElement('span'), { textContent: '%' }));
  slider.setAttribute('aria-valuetext', `${value}% of original volume`);
  $('reset').disabled = value === 25;
}

function render(state) {
  toggle.checked = state.settings.enabled;
  document.body.classList.toggle('off', !state.settings.enabled);
  if (!dragging) showPercent(state.settings.percent);
  const focused = state.tabs.find(tab => tab.id === state.owner);
  $('focus-title').textContent = !state.settings.enabled ? 'Auto volume is off' : focused?.title || 'No audio playing';
  $('focus-title').title = focused?.title || '';
  $('focus-domain').textContent = !state.settings.enabled ? 'Your tabs keep their original volume.' : focused?.domain || 'Start playing something. We’ll take it from there.';
  const others = state.tabs.filter(tab => tab.id !== state.owner);
  $('count').textContent = others.length;
  const list = $('tabs');
  const rows = new Map(Array.from(list.children, row => [Number(row.dataset.tabId), row]));
  const focusedButton = document.activeElement.closest('.focus-tab');
  for (const [index, tab] of others.entries()) {
    const row = rows.get(tab.id) || $('tab-row').content.firstElementChild.cloneNode(true);
    rows.delete(tab.id);
    row.dataset.tabId = tab.id;
    const button = row.querySelector('.focus-tab');
    button.hidden = !state.settings.enabled || !tab.playing;
    button.setAttribute('aria-label', `Focus ${tab.title}`);
    row.querySelector('.tab-title').textContent = tab.title;
    row.querySelector('.tab-title').title = `${tab.title} — ${tab.domain}`;
    const labels = {
      lowered: state.settings.percent === 100 ? 'At original volume' : `Lowered to ${state.settings.percent}%`,
      original: 'At original volume', manual: 'Using your volume setting',
      conflict: 'Player keeps changing volume', unsupported: "Can’t control audio", access: 'Site access needed'
    };
    row.querySelector('.tab-status').textContent = labels[tab.status] || 'At original volume';
    const guidance = {
      access: 'Allow site access in Chrome, then refresh this page.',
      conflict: 'Use the player’s volume, or turn Auto volume off and on to retry.',
      unsupported: 'Use this player’s own volume control.'
    }[tab.status];
    row.querySelector('.tab-help').hidden = !guidance;
    row.querySelector('.tab-help').textContent = guidance || '';
    row.classList.toggle('exception', ['manual', 'conflict', 'unsupported', 'access'].includes(tab.status));
    if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
  }
  for (const row of rows.values()) row.remove();
  if (focusedButton && (!focusedButton.isConnected || focusedButton.hidden)) $('focus-title').focus();
  $('empty').hidden = others.length > 0;
  $('empty').textContent = !state.settings.enabled ? 'Turn on Auto volume to manage overlapping audio.' : 'Play audio in another tab to hear the difference.';
}

function send(message) {
  try { port.postMessage(message); }
  catch { $('notice').hidden = false; $('notice').textContent = 'Connection lost. Close and reopen SoundPilot.'; }
}

$('tabs').addEventListener('click', event => {
  const button = event.target.closest('.focus-tab');
  if (button) send({ type: 'FOCUS_TAB', tabId: Number(button.closest('li').dataset.tabId) });
});
toggle.addEventListener('change', () => send({ type: 'SET_ENABLED', enabled: toggle.checked }));
slider.addEventListener('pointerdown', () => { dragging = true; });
slider.addEventListener('input', () => { const percent = Number(slider.value); showPercent(percent); send({ type: 'SET_PERCENT', percent }); });
slider.addEventListener('change', () => { dragging = false; });
slider.addEventListener('pointerup', () => { dragging = false; });
$('reset').addEventListener('click', () => { showPercent(25); send({ type: 'SET_PERCENT', percent: 25 }); });

try {
  port = chrome.runtime.connect({ name: 'soundpilot-popup' });
  port.onMessage.addListener(state => { if (state.type === 'STATE') render(state); });
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    $('notice').hidden = false;
    $('notice').textContent = 'Connection lost. Close and reopen SoundPilot.';
  });
} catch {
  $('focus-title').textContent = 'Open SoundPilot from Chrome';
  $('focus-domain').textContent = 'Use the extension icon in your toolbar.';
}
