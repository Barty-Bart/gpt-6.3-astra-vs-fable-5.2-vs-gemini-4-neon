'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const money = amount => '$' + amount.toLocaleString('en-US');

const months = [
  ['May', 98400], ['Jun', 104200], ['Jul', 111900], ['Aug', 118000],
  ['Sep', 123500], ['Oct', 125100], ['Nov', 142850]
];
const plans = [
  { name: 'Pro', price: 149, accounts: 488, mrr: 72712, churn: '3.1%', color: '#4260ed',
    note: 'Upgrades to Pro drove revenue growth in November.' },
  { name: 'Enterprise', price: 899, accounts: 54, mrr: 48620, churn: '0.9%', color: '#4cc9ad',
    note: 'Four Enterprise accounts may not renew.' },
  { name: 'Starter', price: 29, accounts: 742, mrr: 21518, churn: '6.9%', color: '#ff9d62',
    note: 'Starter accounts open the most support tickets per dollar of revenue.' }
];
const accounts = [
  { name: 'Kestrel Logistics', plan: 'Enterprise', mrr: 1798, renewal: 'Dec 19', status: 'At risk',
    reason: 'An API timeout ticket has been open for 9 days.',
    color: '#222635', mark: '<path fill="white" d="M7 9h5v9l9-9h6L16 20l9 6h-8l-5-4v4H7Z"/><path fill="#a9b8ff" d="m18 18 9-9v7l-5 5Z"/>' },
  { name: 'Harborline Health', plan: 'Enterprise', mrr: 899, renewal: 'Dec 22', status: 'At risk',
    reason: 'The number of admin seats fell from 18 to 6.',
    color: '#087e80', mark: '<path stroke="white" stroke-width="5" d="M8 17h18M17 8v18"/><path stroke="#88e5cc" stroke-width="4" d="M11 23l12-12"/>' },
  { name: 'Verve Studio Co', plan: 'Pro', mrr: 298, renewal: 'Dec 26', status: 'Upgrade ready',
    reason: 'The team reached its five-seat limit twice this week.',
    color: '#ffdb74', mark: '<path fill="#2d231b" d="M5 9h6l5 11 5-11h6l-8 17h-6Z"/><path d="m12 9 4 8 4-8Z" fill="#2d231b"/>' },
  { name: 'Bramble Freight', plan: 'Enterprise', mrr: 1798, renewal: 'Dec 29', status: 'At risk',
    reason: 'A single sign-on setup ticket has been open for 6 days.',
    color: '#4462d5', mark: '<path fill="white" fill-rule="evenodd" d="M9 7h10a5.5 5.5 0 0 1 3 10 5.5 5.5 0 0 1-2 10H9Zm5 5v3h5v-3Zm0 7v3h6v-3Z"/>' },
  { name: 'Northpine Dental', plan: 'Pro', mrr: 149, renewal: 'Jan 03', status: 'Watch',
    reason: 'The Slack integration was disconnected.',
    color: '#d6e6d5', mark: '<path fill="#225947" d="M17 5 8 17h5l-7 8h22l-7-8h5Z"/>' }
];
const definitions = [
  'Monthly recurring revenue (MRR) is the monthly value of active subscriptions in US dollars. Pro upgrades helped lift MRR by $17,750 in November.',
  'Monthly churn measures the share of paying accounts lost during the month. It rose from 3.7% in October to 4.8% in November, up 1.1 percentage points (pp).',
  'Net revenue retention includes upgrades, downgrades and cancellations among existing accounts. For every $100 those accounts paid last month, they now pay $108.40.'
];

// Draw at the panel’s actual size to keep text and point markers crisp.
const chart = $('.chart');
const range = $('.range select');
let chartType = 'line';
function drawChart() {
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;
  const compact = width < 480;
  const series = months.slice(-Number(range.value));
  const bars = chartType === 'bar';
  const ticks = bars ? [0, 50, 100, 150] : [90, 105, 120, 135, 150];
  const bottom = height - 32;
  const left = compact ? 38 : 54;
  const right = width - (compact ? 11 : 17);
  const step = (right - left) / (series.length - (bars ? 0 : 1));
  const y = value => bottom - (bottom - 12) * (value - ticks[0]) / (150 - ticks[0]);
  const points = series.map(([month, value], i) => ({
    month, value, x: left + (i + (bars ? .5 : 0)) * step, y: y(value / 1000)
  }));
  const last = points.at(-1);
  const grid = ticks.map(tick => `
    <text x="0" y="${y(tick) + 4}">$${tick}${tick ? 'k' : ''}</text>
    <path d="M${left} ${y(tick)}H${right}" stroke="white" stroke-opacity=".25" stroke-dasharray="3 5"/>
  `).join('');
  // Match the slope of adjacent segments without overshooting the monthly data.
  const slopes = points.slice(1).map((p, i) => p.y - points[i].y);
  const tangent = i => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  };
  let line = `M${left} ${points[0].y}`;
  points.slice(1).forEach((p, i) => {
    line += ` C${p.x - 2*step/3} ${points[i].y + tangent(i)/3} ${p.x - step/3} ${p.y - tangent(i+1)/3} ${p.x} ${p.y}`;
  });
  const area = line + `V${bottom}H${left}Z`;
  const marks = points.map(({month, value, x, y}, i) => {
    const current = i === points.length - 1;
    const tipX = Math.min(right - 80, Math.max(left, x - 40));
    const tipY = y > 40 ? y - 39 : y + 15;
    const barWidth = Math.min(step * .58, 78);
    return `
      <g class="point" tabindex="0" role="img" aria-label="${month}, ${money(value)}">
        <text x="${x}" y="${height - 5}" text-anchor="middle">${month}</text>
        ${bars ? `<rect x="${x - barWidth/2}" y="${y}" width="${barWidth}" height="${bottom-y}" fill="white" fill-opacity="${current ? 1 : .65}" rx="4"/>` :
        `<path class="guide" d="M${x} ${y}V${bottom}" stroke="white" opacity="${current ? '.45' : 0}" stroke-dasharray="3 4"/>
        <circle class="halo" r="12" cx="${x}" cy="${y}" fill="white" opacity="${current ? '.23' : 0}"/>
        <circle class="dot" r="${current ? 5.5 : 4.5}" cx="${x}" cy="${y}" fill="${current ? 'white' : '#405cf2'}" stroke="white" stroke-width="2.5"/>`}
        <rect x="${Math.max(left-9, x-step/2)}" y="0" width="${Math.min(right+10,x+step/2)-Math.max(left-9,x-step/2)}" height="${height}" fill="transparent"/>
        <g class="tip" visibility="hidden" pointer-events="none" transform="translate(${tipX} ${tipY})">
          <rect width="80" height="27" rx="6" fill="white"/>
          <text x="40" y="18" text-anchor="middle">${money(value)}</text>
        </g>
      </g>`;
  }).join('');
  chart.innerHTML = `<svg aria-label="Monthly recurring revenue in US dollars" role="group">
    <defs>
      <pattern id="stripes" width="7" height="7" patternUnits="userSpaceOnUse">
        <path d="M-1 1 1-1 M0 7 7 0 M6 8 8 6" stroke="white" stroke-opacity=".28" stroke-width="1"/>
      </pattern>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity=".12"/>
      </linearGradient>
      <mask id="wash"><path d="${area}" fill="url(#fade)"/></mask>
    </defs>
    ${grid}
    ${bars ? '' : `<g mask="url(#wash)">
      <rect x="${left}" width="${last.x - left}" height="${bottom}" fill="white" fill-opacity=".2"/>
      <rect x="${left}" width="${last.x - left}" height="${bottom}" fill="url(#stripes)"/>
    </g><path d="${line}" stroke="white" stroke-width="3"/>`}
    ${marks}
  </svg>`;
  const highlight = point => {
    chart.querySelector('.active')?.classList.remove('active');
    point?.classList.add('active');
  };
  chart.querySelectorAll('.point').forEach(point => {
    point.onpointerenter = point.onfocus = () => highlight(point);
    point.onblur = () => highlight(null);
  });
  chart.onpointerleave = () => highlight(null);
}
new ResizeObserver(drawChart).observe(chart);
range.onchange = drawChart;
$$('[data-type]').forEach(button => {
  button.onclick = () => {
    chartType = button.dataset.type;
    $$('[data-type]').forEach(b => b.setAttribute('aria-pressed', b === button));
    drawChart();
  };
});

const dialog = $('dialog');
function showDialog(title, content) {
  $('#dialog-heading').textContent = title;
  $('.dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  $('.close').focus();
}
$('.close').onclick = () => dialog.close();
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
};
$$('.info').forEach((button, i) => {
  button.onclick = () => showDialog(button.parentElement.textContent, `<p>${definitions[i]}</p>`);
});
$('.notifications').onclick = event => {
  event.currentTarget.classList.add('seen');
  showDialog('November notes', $('.notes-list').outerHTML);
};

const logo = account => `<svg class="logo" viewBox="0 0 34 34" style="background:${account.color}" aria-hidden="true">${account.mark}</svg>`;
const statusTag = status => `<span class="status ${{'At risk':'risk','Upgrade ready':'upgrade','Watch':'watch'}[status]}">${status}</span>`;
const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
function showAccount(account) {
  showDialog(account.name, `
    ${statusTag(account.status)}
    <dl>
      ${row('Plan', account.plan)}
      ${row('Monthly revenue', money(account.mrr))}
      ${row('Renewal', account.renewal + (account.renewal.startsWith('Jan') ? ', 2027' : ', 2026'))}
    </dl>
    <p>${account.reason}</p>`);
}

const filters = $('#filter-box');
const filterButton = $('.filter-btn');
function toggleFilters(open) {
  filters.hidden = !open;
  filterButton.setAttribute('aria-expanded', open);
  if (open) filters.elements.status.focus();
}
function renderAccounts() {
  const status = filters.elements.status.value;
  const plan = filters.elements.plan.value;
  const filtered = accounts.filter(a => (!plan || a.plan === plan) && (!status || a.status === status));
  const filterCount = Number(!!status) + Number(!!plan);
  filterButton.classList.toggle('filtered', filterCount > 0);
  filterButton.innerHTML = icon('filter') + 'Filter' + (filterCount ? ' (' + filterCount + ')' : '');
  $('.count').textContent = filtered.length;
  $('.empty').hidden = filtered.length !== 0;
  $('tbody').innerHTML = filtered.map(a => `
    <tr>
      <td><button class="company" aria-haspopup="dialog">${logo(a)}<span>${a.name}<small>${a.plan}</small></span></button></td>
      <td class="extra">${a.plan}</td><td class="mrr">${money(a.mrr)}</td><td class="renewal">${a.renewal}</td>
      <td class="extra reason">${a.reason}</td><td class="state">${statusTag(a.status)}</td><td>${icon('next')}</td>
    </tr>`).join('');
  $$('tbody tr').forEach((tr, i) => tr.onclick = () => showAccount(filtered[i]));
}
filterButton.onclick = () => toggleFilters(filters.hidden);
filters.onchange = renderAccounts;
filters.onreset = () => requestAnimationFrame(renderAccounts);
filters.onsubmit = event => {
  event.preventDefault();
  toggleFilters(false);
  filterButton.focus();
};
$('.empty button').onclick = () => filters.reset();
document.addEventListener('click', event => {
  if (!event.target.closest('.filters')) toggleFilters(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !filters.hidden) {
    toggleFilters(false);
    filterButton.focus();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    toggleFilters(false);
    searchAccounts();
  }
});

function searchAccounts() {
  showDialog('Search accounts', '<input type="search" aria-label="Search accounts" placeholder="Account name or plan"><div class="results"></div>');
  const input = $('input[type=search]');
  const results = $('.results');
  input.oninput = () => {
    const query = input.value.trim().toLowerCase();
    const matches = accounts.filter(a => (a.name + ' ' + a.plan).toLowerCase().includes(query));
    results.innerHTML = matches.map(a => `<button class="result company">${logo(a)}<span>${a.name}<small>${a.plan}</small></span>${icon('next')}</button>`).join('') || '<p>No matching accounts in this report.</p>';
    $$('.result').forEach((button, i) => button.onclick = () => showAccount(matches[i]));
  };
  input.onkeydown = event => {
    if (event.key === 'Enter') $('.result')?.click();
  };
  input.oninput();
  input.focus();
}
$('kbd').textContent = navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K';
$('.search').onclick = searchAccounts;

const totalMRR = plans.reduce((sum, plan) => sum + plan.mrr, 0);
const share = plan => (100 * plan.mrr / totalMRR).toFixed(1) + '%';

function planDetails(plan, full = false) {
  const heading = full
    ? `<h3 class="plan-name" style="--tint:${plan.color}">${plan.name} <small>${share(plan)} of MRR</small></h3>`
    : `<h3>${money(plan.price)} per month</h3>`;
  return `<div class="plan-info">${heading}
    <dl>
      ${full ? row('Monthly price', money(plan.price)) : ''}
      ${row('Paid accounts', plan.accounts)}
      ${row('Monthly revenue', money(plan.mrr))}
      ${row('Monthly churn', plan.churn)}
    </dl>
    <p>${plan.note}</p></div>`;
}
function renderPlans(full) {
  const bar = plans.map(p => `<span style="--tint:${p.color};flex:${p.mrr}"></span>`).join('');
  const summary = plans.map(p => `<button class="plan" style="--tint:${p.color}" aria-haspopup="dialog">
    <span class="plan-name"><span>${p.name}<small>${p.accounts} accounts</small></span></span>
    <span>${money(p.mrr)}</span><span>${share(p)}</span>
  </button>`).join('');
  const details = `<div class="plan-details">${plans.map(p => planDetails(p, true)).join('')}</div>`;
  $('.breakdown').innerHTML = `<div class="stack" aria-hidden="true">${bar}</div>${full ? details : summary}`;
  $$('.plan').forEach((button, i) => {
    button.onclick = () => showDialog(plans[i].name, planDetails(plans[i]));
  });
}

function navigate() {
  const page = ['accounts','plans'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  document.body.dataset.page = page;
  $$('nav a').forEach(a => {
    if (a.hash === '#' + page) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  $('h1').textContent = { overview:'Revenue overview', accounts:'Accounts', plans:'Plans' }[page];
  document.title = $('h1').textContent + ' · NexaPulse';
  $$('.dashboard > *').forEach(section => {
    section.hidden = page !== 'overview' && !section.classList.contains(page);
  });
  renderPlans(page === 'plans');
  window.scrollTo(0,0);
}
window.addEventListener('hashchange', navigate);
renderAccounts();
navigate();

$('.export').onclick = () => {
  const rows = [
    ['NexaPulse', 'November 2026', 'USD'],
    ['Metric','Value','Monthly change'],
    ['Monthly recurring revenue',totalMRR,'14.2%'],
    ['Paid workspaces',1284,94],
    ['Monthly churn','4.8%','1.1 percentage points'],
    ['Net revenue retention','108.4%'], [],
    ['Month','MRR'], ...months, [],
    ['Plan','Monthly price','Accounts','MRR','Churn'],
    ...plans.map(p => [p.name, p.price, p.accounts, p.mrr, p.churn]), [],
    ['Account','Plan','MRR','Renewal','Reason for review','Status'],
    ...accounts.map(a => [a.name,a.plan,a.mrr,a.renewal,a.reason,a.status]), [],
    ['November notes'],
    ...Array.from($$('.notes .notes-list article'), article => [article.querySelector('h3').textContent, article.querySelector('p').textContent])
  ];
  const csv = rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"','""') + '"').join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  link.download = 'NexaPulse-Nov-2026.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
