import { rankScope } from './leaderboard-core.mjs';

(() => {
  const base = window.SVAU_BASE || '/';
  const page = document.body.dataset.page;
  const menu = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.primary-nav');
  menu?.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    nav.classList.toggle('open', open);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav?.classList.contains('open')) {
      nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.focus();
    }
  });
  if (!['leaderboard', 'analytics'].includes(page)) return;

  const load = async file => {
    const response = await fetch(`${base}data/${file}`);
    if (!response.ok) throw new Error(`Could not load ${file}`);
    return response.json();
  };
  Promise.all(['datasets.json', 'methods.json', 'metrics.json', 'results-primary.json', 'release.json'].map(load))
    .then(([datasets, methods, metrics, result, release]) => {
      const context = { datasets, methods, metrics, rows: result.rows, release };
      if (page === 'leaderboard') initLeaderboard(context);
      else initAnalytics(context);
    })
    .catch(error => {
      const target = document.getElementById(`${page}-app`);
      if (target) target.innerHTML = `<p role="alert">The results could not be loaded. ${escapeHtml(error.message)}</p>`;
    });

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  const format = value => value == null ? '—' : value.toFixed(3);
  const scopeLabel = (id, datasets) => id === 'global' ? 'Global' : datasets.find(d => d.id === id)?.name ?? id;
  const methodName = (id, methods) => methods.find(m => m.id === id)?.name ?? id;
  const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  function download(name, content, type) {
    const href = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = href; link.download = name; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  function updateQuery(values) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value && value !== 'all') params.set(key, value);
    }
    history.replaceState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}${location.hash}`);
  }

  function initLeaderboard({ datasets, methods, metrics, rows, release }) {
    const byId = Object.fromEntries(methods.map(method => [method.id, method]));
    const metricById = Object.fromEntries(metrics.map(metric => [metric.id, metric]));
    const scopes = ['global', ...datasets.map(dataset => dataset.id)];
    const views = [
      ['all', 'All metrics', metrics.map(metric => metric.id)],
      ['detection', 'Detection & localization', ['auroc', 'ap', 'seg05']],
      ['semantic', 'Semantic understanding', ['bertr', 'judgeq', 'judgesame', 'judgef1']],
      ['assertion', 'Anomaly assertion', ['assert', 'false']]
    ];
    const params = new URLSearchParams(location.search);
    const state = {
      dataset: scopes.includes(params.get('dataset')) ? params.get('dataset') : 'global',
      view: views.some(view => view[0] === params.get('view')) ? params.get('view') : 'all',
      sort: metricById[params.get('sort')] ? params.get('sort') : 'judgesame',
      dir: ['asc', 'desc'].includes(params.get('dir')) ? params.get('dir') : null,
      q: params.get('q') ?? '',
      type: ['Published approach', 'Zero-shot baseline'].includes(params.get('type')) ? params.get('type') : 'all',
      compare: (params.get('compare') ?? '').split(',').filter(id => byId[id]).slice(0, 4)
    };
    if (!state.dir) state.dir = metricById[state.sort].direction;
    const el = id => document.getElementById(id);
    const scopeTabs = el('scope-tabs');
    const viewTabs = el('view-tabs');
    const search = el('method-search');
    const type = el('method-type');
    search.value = state.q; type.value = state.type;
    const sync = () => updateQuery({ dataset: state.dataset === 'global' ? '' : state.dataset, view: state.view, sort: state.sort === 'judgesame' ? '' : state.sort, dir: state.dir === metricById[state.sort].direction ? '' : state.dir, q: state.q, type: state.type, compare: state.compare.join(',') });
    const scopeRows = () => rows.filter(row => row.scope_id === state.dataset);
    const ordered = () => rankScope(scopeRows(), state.sort, state.dir, Object.fromEntries(methods.map(method => [method.id, method.name])));
    function render() {
      sync();
      scopeTabs.innerHTML = scopes.map(id => `<button type="button" class="${state.dataset === id ? 'active' : ''}" data-scope="${id}" aria-pressed="${state.dataset === id}">${scopeLabel(id, datasets)}</button>`).join('');
      viewTabs.innerHTML = views.map(([id, label]) => `<button type="button" class="${state.view === id ? 'active' : ''}" data-view="${id}" aria-pressed="${state.view === id}">${label}</button>`).join('');
      const columns = views.find(view => view[0] === state.view)[2];
      const groups = [];
      for (const id of columns) {
        const group = metricById[id].group;
        const last = groups.at(-1);
        if (last?.name === group) last.count++;
        else groups.push({ name: group, count: 1 });
      }
      const table = el('leaderboard-table');
      table.querySelector('thead').innerHTML = `<tr><th scope="col" rowspan="2">Rank</th><th scope="col" rowspan="2">Method / compare</th>${groups.map(group => `<th class="group-heading" scope="colgroup" colspan="${group.count}">${group.name}</th>`).join('')}</tr><tr>${columns.map(id => {
        const m = metricById[id];
        return `<th scope="col" ${state.sort === id ? `aria-sort="${state.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" class="sort-button ${state.sort === id ? 'active' : ''}" data-sort="${id}" title="${escapeHtml(m.definition)} ${m.direction === 'asc' ? 'Lower' : 'Higher'} is better." aria-label="Sort by ${m.label}; ${m.direction === 'asc' ? 'lower' : 'higher'} is better; currently ${state.sort === id ? state.dir === 'asc' ? 'ascending' : 'descending' : 'unsorted'}">${m.label} ${m.direction === 'asc' ? '↓' : '↑'}${state.sort === id ? `<span class="sort-indicator">· ${state.dir === 'asc' ? 'ascending' : 'descending'}</span>` : ''}</button></th>`;
      }).join('')}</tr>`;
      const { sorted, ranks } = ordered();
      const best = Object.fromEntries(metrics.map(metric => [metric.id, metric.direction === 'asc'
        ? Math.min(...scopeRows().map(row => row.metrics[metric.id]).filter(value => value != null))
        : Math.max(...scopeRows().map(row => row.metrics[metric.id]).filter(value => value != null))]));
      const query = state.q.toLocaleLowerCase();
      const filtered = sorted.filter(row => byId[row.method_id].name.toLocaleLowerCase().includes(query) && (state.type === 'all' || byId[row.method_id].family === state.type));
      table.querySelector('tbody').innerHTML = filtered.map(row => `<tr><td class="rank">${ranks.get(row.method_id) ?? '—'}</td><th scope="row"><span class="method-cell"><span><button type="button" data-detail="${row.method_id}">${escapeHtml(byId[row.method_id].name)}</button>${byId[row.method_id].family === 'Zero-shot baseline' ? '<small> ZS</small>' : ''}</span><input class="compare-check" type="checkbox" data-compare="${row.method_id}" aria-label="Compare ${escapeHtml(byId[row.method_id].name)}" ${state.compare.includes(row.method_id) ? 'checked' : ''}></span></th>${columns.map(id => `<td class="${row.metrics[id] == null ? 'missing' : row.metrics[id] === best[id] ? 'best' : ''}" ${row.metrics[id] === best[id] ? 'title="Best in selected scope at published precision"' : ''}>${format(row.metrics[id])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${columns.length + 2}" style="text-align:left;padding:25px">No configurations match these filters.</td></tr>`;
      el('table-title').textContent = `${scopeLabel(state.dataset, datasets)} · ${views.find(view => view[0] === state.view)[1]}`;
      el('table-subtitle').textContent = state.dataset === 'global' ? 'Four-dataset equal-weight mean · published Table 20' : `Dataset-specific evaluation · published Table 3`;
      el('result-count').textContent = `${filtered.length} of ${sorted.length} configurations · ranked by ${metricById[state.sort].label} ${state.dir === 'asc' ? 'ascending' : 'descending'}`;
      renderCompare();
    }
    function renderCompare() {
      const bar = el('compare-bar');
      const panel = el('compare-panel');
      bar.hidden = !state.compare.length; panel.hidden = state.compare.length < 2;
      el('compare-count').textContent = `${state.compare.length} of 4 configurations selected`;
      el('compare-analytics').href = `${base}analytics/?dataset=${state.dataset}&compare=${state.compare.join(',')}`;
      if (state.compare.length < 2) return;
      const selected = state.compare.map(id => scopeRows().find(row => row.method_id === id));
      panel.innerHTML = `<h3>Side-by-side · ${scopeLabel(state.dataset, datasets)}</h3><div class="table-frame compare-table"><table><thead><tr><th scope="col">Metric</th>${selected.map(row => `<th scope="col">${escapeHtml(byId[row.method_id].name)}</th>`).join('')}</tr></thead><tbody>${metrics.map(metric => `<tr><th scope="row" title="${escapeHtml(metric.definition)}">${metric.label} ${metric.direction === 'asc' ? '↓' : '↑'}</th>${selected.map(row => `<td>${format(row.metrics[metric.id])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    scopeTabs.addEventListener('click', event => { const button = event.target.closest('[data-scope]'); if (button) { state.dataset = button.dataset.scope; render(); } });
    viewTabs.addEventListener('click', event => { const button = event.target.closest('[data-view]'); if (button) { state.view = button.dataset.view; render(); } });
    el('leaderboard-table').addEventListener('click', event => {
      const sort = event.target.closest('[data-sort]');
      if (sort) {
        if (state.sort === sort.dataset.sort) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort = sort.dataset.sort; state.dir = metricById[state.sort].direction; }
        render(); return;
      }
      const detail = event.target.closest('[data-detail]');
      if (detail) showDetail(detail.dataset.detail);
    });
    el('leaderboard-table').addEventListener('change', event => {
      const checkbox = event.target.closest('[data-compare]'); if (!checkbox) return;
      const id = checkbox.dataset.compare;
      if (checkbox.checked) {
        if (state.compare.length >= 4) { checkbox.checked = false; return; }
        state.compare.push(id);
      } else state.compare = state.compare.filter(value => value !== id);
      render();
    });
    search.addEventListener('input', () => { state.q = search.value.trim(); render(); });
    type.addEventListener('change', () => { state.type = type.value; render(); });
    el('reset-leaderboard').addEventListener('click', () => { Object.assign(state, { dataset: 'global', view: 'all', sort: 'judgesame', dir: 'desc', q: '', type: 'all', compare: [] }); search.value = ''; type.value = 'all'; render(); });
    el('clear-compare').addEventListener('click', () => { state.compare = []; render(); });
    function fullExport(kind) {
      const scope = scopeRows().sort((a, b) => methodName(a.method_id, methods).localeCompare(methodName(b.method_id, methods)));
      const stem = `scenevau-${release.id}-${state.dataset}-full`;
      if (kind === 'json') {
        download(`${stem}.json`, JSON.stringify({ release, scope_id: state.dataset, rows: scope }, null, 2) + '\n', 'application/json');
      } else {
        const header = ['release_id', 'scope_id', 'method_id', 'method', ...metrics.map(m => m.id)];
        const lines = [header.map(csvCell).join(','), ...scope.map(row => [row.release_id, row.scope_id, row.method_id, methodName(row.method_id, methods), ...metrics.map(m => row.metrics[m.id])].map(csvCell).join(','))];
        download(`${stem}.csv`, lines.join('\n') + '\n', 'text/csv');
      }
    }
    el('export-csv').addEventListener('click', () => fullExport('csv'));
    el('export-json').addEventListener('click', () => fullExport('json'));
    const dialog = el('method-dialog');
    el('method-dialog').querySelector('.dialog-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    function showDetail(id) {
      const method = byId[id];
      const row = scopeRows().find(item => item.method_id === id);
      el('method-dialog-content').innerHTML = `<div class="method-tag">${escapeHtml(method.family)} · ${escapeHtml(method.adaptation)}</div><h2 id="dialog-title">${escapeHtml(method.name)}</h2><p>${escapeHtml(method.pipeline)}</p><dl><dt>Caption unit</dt><dd>${escapeHtml(method.captionUnit)}</dd><dt>Available outputs</dt><dd>${escapeHtml(method.outputs)}</dd><dt>Evaluation</dt><dd>${escapeHtml(release.label)} · ${scopeLabel(state.dataset, datasets)}</dd><dt>${metricById[state.sort].label}</dt><dd>${format(row.metrics[state.sort])}</dd></dl><p class="dialog-note">Configuration details follow Appendix B Table 6. The evaluated pipeline may differ from the original method. Paper and code URLs have not been verified for public release.</p>`;
      dialog.showModal();
    }
    render();
  }

  function initAnalytics({ datasets, methods, metrics, rows }) {
    const scopes = ['global', ...datasets.map(dataset => dataset.id)];
    const byId = Object.fromEntries(methods.map(method => [method.id, method]));
    const metricById = Object.fromEntries(metrics.map(metric => [metric.id, metric]));
    const params = new URLSearchParams(location.search);
    const selected = (params.get('compare') ?? '').split(',').filter(id => byId[id]).slice(0, 4);
    const state = { dataset: scopes.includes(params.get('dataset')) ? params.get('dataset') : 'streetscene', highlighted: selected.length ? selected : ['qvad', 'latern'], metric: metricById[params.get('metric')] ? params.get('metric') : 'judgesame' };
    const el = id => document.getElementById(id);
    const scopeSelect = el('analytics-scope');
    const highlightSelect = el('analytics-highlight');
    const metricSelect = el('analytics-metric');
    scopeSelect.innerHTML = scopes.map(id => `<option value="${id}">${scopeLabel(id, datasets)}</option>`).join('');
    highlightSelect.innerHTML = methods.map(method => `<label><input type="checkbox" value="${method.id}"><span>${escapeHtml(method.name)}</span></label>`).join('');
    metricSelect.innerHTML = metrics.map(metric => `<option value="${metric.id}">${metric.label} ${metric.direction === 'asc' ? '↓' : '↑'}</option>`).join('');
    const colors = ['#087f75','#b5693f','#5579a9','#8b6fa0','#c18f30','#5b8793','#a85b67','#4e7882','#8a9b43','#bf7555','#5b6bb2','#967153','#b2548f','#55824e','#7c7c92'];
    const color = id => colors[methods.findIndex(method => method.id === id) % colors.length];
    const current = () => rows.filter(row => row.scope_id === state.dataset);
    const annotations = () => state.highlighted.map(id => ({ id, name: byId[id].name, color: color(id) }));
    function render() {
      scopeSelect.value = state.dataset; metricSelect.value = state.metric;
      for (const checkbox of highlightSelect.querySelectorAll('input')) checkbox.checked = state.highlighted.includes(checkbox.value);
      el('highlight-count').textContent = state.highlighted.length ? state.highlighted.map(id => byId[id].name).join(', ') : 'None selected';
      updateQuery({ dataset: state.dataset === 'streetscene' ? '' : state.dataset, compare: state.highlighted.join(','), metric: state.metric === 'judgesame' ? '' : state.metric });
      scatter('detection', 'auroc', 'judgesame', [0.4, 0.9], [0, 0.75]);
      scatter('similarity', 'bertr', 'judgesame', [0, 0.6], [0, 0.75]);
      scatter('assertion', 'false', 'assert', [0, 0.8], [0, 1]);
      renderDataset(); renderCompare(); renderTable();
      if (params.get('chart')) document.getElementById(`${params.get('chart')}-chart`)?.classList.add('chart-target');
    }
    function scatter(chart, xKey, yKey, xRange, yRange) {
      const holder = document.querySelector(`[data-chart="${chart}"]`);
      const points = current().filter(row => row.metrics[xKey] != null && row.metrics[yKey] != null);
      const missing = current().length - points.length;
      const width = 520, height = 305, left = 62, top = 18, right = 22, bottom = 52;
      const plotW = width - left - right, plotH = height - top - bottom;
      const x = value => left + (value - xRange[0]) / (xRange[1] - xRange[0]) * plotW;
      const y = value => top + plotH - (value - yRange[0]) / (yRange[1] - yRange[0]) * plotH;
      let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${metricById[xKey].label} versus ${metricById[yKey].label} for ${scopeLabel(state.dataset, datasets)}; ${points.length} comparable configurations">`;
      for (let tick = 0; tick <= 4; tick++) {
        const xv = xRange[0] + tick * (xRange[1] - xRange[0]) / 4;
        const yv = yRange[0] + tick * (yRange[1] - yRange[0]) / 4;
        svg += `<line class="plot-grid" x1="${x(xv)}" x2="${x(xv)}" y1="${top}" y2="${top + plotH}"/><line class="plot-grid" x1="${left}" x2="${left + plotW}" y1="${y(yv)}" y2="${y(yv)}"/><text class="plot-tick" x="${x(xv)}" y="${top + plotH + 17}" text-anchor="middle">${xv.toFixed(2)}</text><text class="plot-tick" x="${left - 9}" y="${y(yv) + 3}" text-anchor="end">${yv.toFixed(2)}</text>`;
      }
      svg += `<line class="plot-axis" x1="${left}" x2="${left + plotW}" y1="${top + plotH}" y2="${top + plotH}"/><line class="plot-axis" x1="${left}" x2="${left}" y1="${top}" y2="${top + plotH}"/><text class="plot-label" x="${left + plotW / 2}" y="${height - 8}" text-anchor="middle">${metricById[xKey].label}${xKey === 'false' ? ' · normal windows, lower is better' : ''}</text><text class="plot-label" transform="translate(16 ${top + plotH / 2}) rotate(-90)" text-anchor="middle">${metricById[yKey].label}${yKey === 'assert' ? ' · events' : ''}</text>`;
      points.forEach(row => {
        const px = x(row.metrics[xKey]), py = y(row.metrics[yKey]);
        const selected = state.highlighted.includes(row.method_id);
        const fill = color(row.method_id);
        const label = `${byId[row.method_id].name}, ${scopeLabel(state.dataset, datasets)}: ${metricById[xKey].label} ${format(row.metrics[xKey])}, ${metricById[yKey].label} ${format(row.metrics[yKey])}`;
        if (byId[row.method_id].family === 'Zero-shot baseline') {
          svg += `<rect class="plot-point ${selected ? 'selected' : ''}" x="${px - 4.2}" y="${py - 4.2}" width="8.4" height="8.4" transform="rotate(45 ${px} ${py})" fill="${fill}" tabindex="0" aria-label="${escapeHtml(label)}"><title>${escapeHtml(label)}</title></rect>`;
        } else svg += `<circle class="plot-point ${selected ? 'selected' : ''}" cx="${px}" cy="${py}" r="${selected ? 6.2 : 4.7}" fill="${fill}" tabindex="0" aria-label="${escapeHtml(label)}"><title>${escapeHtml(label)}</title></circle>`;
        if (selected) svg += `<text class="point-label" x="${px + 8}" y="${py - 7}">${escapeHtml(byId[row.method_id].name)}</text>`;
      });
      svg += '</svg>';
      holder.innerHTML = svg + `<div class="chart-legend"><span>● Published approach</span><span>◆ Zero-shot baseline</span><span>Outline = highlighted</span></div><div class="chart-caption">${points.length} plotted · ${missing} unavailable ${missing === 1 ? 'point' : 'points'} omitted · published precision: 0.001</div>`;
    }
    function renderDataset() {
      const holder = document.querySelector('[data-chart="dataset"]');
      const metric = metricById[state.metric];
      const ids = state.highlighted.length ? state.highlighted : ['qvad', 'latern'];
      const max = state.metric === 'judgeq' ? 5 : state.metric === 'bertr' ? 0.65 : 1;
      holder.innerHTML = ids.map(id => `<div class="dataset-bar-group"><h3 style="color:${color(id)}">${escapeHtml(byId[id].name)} · ${metric.label}</h3>${datasets.map(dataset => {
        const value = rows.find(row => row.scope_id === dataset.id && row.method_id === id)?.metrics[state.metric];
        return `<div class="dataset-bar-row"><span>${dataset.name}</span><div class="dataset-bar-track">${value == null ? '' : `<span class="dataset-bar-fill" style="width:${Math.max(0, value / max * 100)}%;background:${color(id)}"></span>`}</div><strong>${format(value)}</strong></div>`;
      }).join('')}</div>`).join('') + `<div class="chart-caption">${metric.label}: ${metric.definition} ${metric.direction === 'asc' ? 'Lower is better.' : 'Higher is better.'} Bars share a ${max} maximum.</div>`;
    }
    function renderCompare() {
      const holder = document.querySelector('[data-chart="compare"]');
      if (!state.highlighted.length) { holder.innerHTML = '<p class="chart-empty">Select up to four methods to compare their metric profiles.</p>'; return; }
      const chosen = current().filter(row => state.highlighted.includes(row.method_id));
      holder.innerHTML = metrics.map(metric => {
        const max = metric.id === 'judgeq' ? 5 : metric.id === 'bertr' ? 0.65 : 1;
        return `<div class="metric-compare"><div class="metric-compare-head"><span title="${escapeHtml(metric.definition)}">${metric.label} ${metric.direction === 'asc' ? '↓' : '↑'}</span><span>Scale 0–${max}</span></div><div class="mini-bars">${chosen.map(row => `<div class="mini-bar"><span>${escapeHtml(byId[row.method_id].name)}</span><span class="mini-bar-track">${row.metrics[metric.id] == null ? '' : `<span class="mini-bar-fill" style="width:${Math.max(0, row.metrics[metric.id] / max * 100)}%;background:${color(row.method_id)}"></span>`}</span><strong>${format(row.metrics[metric.id])}</strong></div>`).join('')}</div></div>`;
      }).join('');
    }
    function renderTable() {
      const holder = el('analytics-table');
      holder.innerHTML = `<table><thead><tr><th scope="col">Method</th>${metrics.map(metric => `<th scope="col" title="${escapeHtml(metric.definition)}">${metric.label}</th>`).join('')}</tr></thead><tbody>${current().sort((a, b) => methodName(a.method_id, methods).localeCompare(methodName(b.method_id, methods))).map(row => `<tr><th scope="row">${escapeHtml(byId[row.method_id].name)}</th>${metrics.map(metric => `<td>${row.metrics[metric.id] == null ? '' : format(row.metrics[metric.id])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    scopeSelect.addEventListener('change', () => { state.dataset = scopeSelect.value; render(); });
    highlightSelect.addEventListener('change', event => {
      const chosen = Array.from(highlightSelect.querySelectorAll('input:checked')).map(input => input.value);
      if (chosen.length > 4) { event.target.checked = false; return; }
      state.highlighted = chosen; render();
    });
    metricSelect.addEventListener('change', () => { state.metric = metricSelect.value; render(); });
    el('analytics-reset').addEventListener('click', () => { Object.assign(state, { dataset: 'streetscene', highlighted: ['qvad', 'latern'], metric: 'judgesame' }); render(); });
    el('analytics-export').addEventListener('click', () => {
      const header = ['chart_scope', 'scope_id', 'method_id', 'method', ...metrics.map(metric => metric.id)];
      const data = [...current().map(row => ['scope', row.scope_id, row.method_id, byId[row.method_id].name, ...metrics.map(metric => row.metrics[metric.id])]), ...rows.filter(row => state.highlighted.includes(row.method_id) && row.scope_id !== 'global').map(row => ['dataset_comparison', row.scope_id, row.method_id, byId[row.method_id].name, ...metrics.map(metric => row.metrics[metric.id])])];
      download(`scenevau-analytics-${state.dataset}.csv`, [header, ...data].map(record => record.map(csvCell).join(',')).join('\n') + '\n', 'text/csv');
    });
    render();
  }
})();
