let dashboardData = null;
let mainChart = null;
let basketChart = null;

// Register Chart.js annotation plugin
if (typeof Chart !== 'undefined' && typeof chartjsPluginAnnotation !== 'undefined') {
    Chart.register(chartjsPluginAnnotation);
}

const COLORS = {
    nvda: '#76b900',
    sp500: '#4a90e2',
    our5: '#3b82f6',
    alek9: '#f59e0b',
    contracts: [
        '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
        '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
        '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef'
    ]
};

async function loadData() {
    try {
        const response = await fetch('./data/dashboard-data.json');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        dashboardData = await response.json();
        initializeDashboard();
    } catch (error) {
        console.error('Error loading dashboard data:', error);
        document.querySelector('.container').innerHTML = `
            <div style="padding: 2rem; text-align: center; color: #ef4444;">
                <h2>Error Loading Data</h2>
                <p>Could not load dashboard data. Please check the console for details.</p>
                <p style="font-size: 0.875rem; color: #6b7280;">${error.message}</p>
            </div>
        `;
    }
}

function initializeDashboard() {
    updateKPIs();
    renderContractPills();
    renderMainChart();
    renderBasketChart();
    renderContractsTable();
    attachEventListeners();
}

function updateKPIs() {
    const latestDate = dashboardData.metadata.window.end;
    document.getElementById('latestDate').textContent = formatDate(latestDate);

    const nvdaSeries = dashboardData.underlying.series;
    const sp500Series = dashboardData.benchmark.series;
    const our5Daily = dashboardData.basket_totals.our_5.daily;
    const alek9Daily = dashboardData.basket_totals.alek_9.daily;

    const latestNvda = nvdaSeries[nvdaSeries.length - 1];
    const prevNvda = nvdaSeries[nvdaSeries.length - 2];
    updateKPI('nvdaClose', 'nvdaChange', latestNvda.close, prevNvda.close);

    const latestSp500 = sp500Series[sp500Series.length - 1];
    const prevSp500 = sp500Series[sp500Series.length - 2];
    updateKPI('sp500Close', 'sp500Change', latestSp500.close, prevSp500.close);

    const latestOur5 = our5Daily[our5Daily.length - 1];
    const prevOur5 = our5Daily[our5Daily.length - 2];
    updateKPI('our5Value', 'our5Change', latestOur5.value_1_each_usd, prevOur5.value_1_each_usd, '$', 2);

    const latestAlek9 = alek9Daily[alek9Daily.length - 1];
    const prevAlek9 = alek9Daily[alek9Daily.length - 2];
    updateKPI('alek9Value', 'alek9Change', latestAlek9.value_1_each_usd, prevAlek9.value_1_each_usd, '$', 2);
}

function updateKPI(valueId, changeId, current, previous, prefix = '$', decimals = 2) {
    const valueEl = document.getElementById(valueId);
    const changeEl = document.getElementById(changeId);

    if (current !== null && current !== undefined) {
        valueEl.textContent = `${prefix}${current.toFixed(decimals)}`;
    } else {
        valueEl.textContent = '--';
    }

    if (current !== null && previous !== null && current !== undefined && previous !== undefined) {
        const change = ((current - previous) / previous) * 100;
        const changeText = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
        changeEl.textContent = changeText;
        changeEl.className = `kpi-change ${change >= 0 ? 'positive' : 'negative'}`;
    } else {
        changeEl.textContent = '--';
        changeEl.className = 'kpi-change';
    }
}

function formatDate(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getBasketContracts(basketKey) {
    return dashboardData.baskets[basketKey].contracts;
}

function renderContractPills() {
    const container = document.getElementById('contractPills');
    const basketKey = document.querySelector('.basket-tab.active').dataset.basket;
    const contracts = getBasketContracts(basketKey);

    container.innerHTML = contracts.map((occ, index) => {
        const contract = dashboardData.contracts.find(c => c.occ_symbol === occ);
        return `<button class="contract-pill active" data-contract="${occ}">${contract.label}</button>`;
    }).join('');

    container.querySelectorAll('.contract-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            pill.classList.toggle('active');
            renderMainChart();
        });
    });
}

function getActiveContracts() {
    const pills = document.querySelectorAll('.contract-pill.active');
    return Array.from(pills).map(pill => pill.dataset.contract);
}

function renderMainChart() {
    const metric = document.getElementById('metricSelect').value;
    const activeContracts = getActiveContracts();
    const showNvda = document.getElementById('overlayNVDA').checked;
    const showSp500 = document.getElementById('overlaySP500').checked;
    const isPctMetric = metric.startsWith('pct_');

    const overlayControls = document.getElementById('overlayControls');
    overlayControls.style.display = isPctMetric ? 'flex' : 'none';

    const datasets = [];

    activeContracts.forEach((occ, index) => {
        const contract = dashboardData.contracts.find(c => c.occ_symbol === occ);
        const data = contract.series
            .filter(d => !d.missing)
            .map(d => ({
                x: d.date,
                y: d[metric]
            }));

        datasets.push({
            label: contract.label,
            data: data,
            borderColor: COLORS.contracts[index % COLORS.contracts.length],
            backgroundColor: COLORS.contracts[index % COLORS.contracts.length] + '20',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.1,
            spanGaps: false
        });
    });

    if (isPctMetric && showNvda) {
        const nvdaData = dashboardData.underlying.series.map(d => ({
            x: d.date,
            y: d[metric]
        }));
        datasets.push({
            label: 'NVDA Stock',
            data: nvdaData,
            borderColor: COLORS.nvda,
            borderWidth: 2,
            borderDash: [5, 5],
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.1
        });
    }

    if (isPctMetric && showSp500) {
        const sp500Data = dashboardData.benchmark.series.map(d => ({
            x: d.date,
            y: d[metric]
        }));
        datasets.push({
            label: 'S&P 500',
            data: sp500Data,
            borderColor: COLORS.sp500,
            borderWidth: 2,
            borderDash: [5, 5],
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.1
        });
    }

    const annotations = isPctMetric ? createEventAnnotations() : {};

    const ctx = document.getElementById('mainChart').getContext('2d');
    
    if (mainChart) {
        mainChart.destroy();
    }

    mainChart = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        padding: 15,
                        font: { size: 11 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.y;
                            if (value === null) return label + ': N/A';
                            if (isPctMetric) {
                                return label + ': ' + value.toFixed(2) + '%';
                            } else if (metric === 'iv_computed') {
                                return label + ': ' + value.toFixed(2) + '%';
                            } else {
                                return label + ': $' + value.toFixed(2);
                            }
                        }
                    }
                },
                annotation: {
                    annotations: annotations
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'MMM d'
                        }
                    },
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            if (isPctMetric || metric === 'iv_computed') {
                                return value.toFixed(0) + '%';
                            } else {
                                return '$' + value.toFixed(0);
                            }
                        }
                    }
                }
            }
        }
    });
}

function createEventAnnotations() {
    const annotations = {};
    dashboardData.events.forEach((event, index) => {
        annotations[`event${index}`] = {
            type: 'line',
            xMin: event.date,
            xMax: event.date,
            borderColor: 'rgba(107, 114, 128, 0.5)',
            borderWidth: 1,
            borderDash: [3, 3],
            label: {
                display: true,
                content: event.label,
                position: 'start',
                backgroundColor: 'rgba(107, 114, 128, 0.8)',
                color: 'white',
                font: { size: 9 },
                padding: 4,
                rotation: 270
            }
        };
    });
    return annotations;
}

function renderBasketChart() {
    const metric = document.getElementById('basketMetricSelect').value;
    const our5Data = dashboardData.basket_totals.our_5.daily;
    const alek9Data = dashboardData.basket_totals.alek_9.daily;

    const our5Series = our5Data.map(d => ({
        x: d.date,
        y: metric === 'value' ? d.value_1_each_usd : d.pct_from_nov20
    }));

    const alek9Series = alek9Data.map(d => ({
        x: d.date,
        y: metric === 'value' ? d.value_1_each_usd : d.pct_from_nov20
    }));

    const ctx = document.getElementById('basketChart').getContext('2d');
    
    if (basketChart) {
        basketChart.destroy();
    }

    basketChart = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [
                {
                    label: "Our 5 ($150 calls)",
                    data: our5Series,
                    borderColor: COLORS.our5,
                    backgroundColor: COLORS.our5 + '20',
                    borderWidth: 3,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    tension: 0.1
                },
                {
                    label: "Alek's 9 calls",
                    data: alek9Series,
                    borderColor: COLORS.alek9,
                    backgroundColor: COLORS.alek9 + '20',
                    borderWidth: 3,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    tension: 0.1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        padding: 15,
                        font: { size: 12 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.y;
                            if (value === null) return label + ': N/A';
                            if (metric === 'value') {
                                return label + ': $' + value.toFixed(2);
                            } else {
                                return label + ': ' + value.toFixed(2) + '%';
                            }
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'MMM d'
                        }
                    },
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            if (metric === 'value') {
                                return '$' + value.toFixed(0);
                            } else {
                                return value.toFixed(0) + '%';
                            }
                        }
                    }
                }
            }
        }
    });
}

function renderContractsTable() {
    const filterKey = document.getElementById('tableFilterSelect').value;
    const contracts = filterKey === 'all_13' 
        ? dashboardData.contracts 
        : dashboardData.contracts.filter(c => 
            filterKey === 'our_5' ? c.in_our_5 : c.in_alek_9
        );

    const tbody = document.getElementById('contractsTableBody');
    const latestDate = dashboardData.metadata.window.end;

    tbody.innerHTML = contracts.map(contract => {
        const latestData = contract.series.find(d => d.date === latestDate && !d.missing);
        const prevData = contract.series[contract.series.findIndex(d => d.date === latestDate) - 1];

        let basketTag = '';
        if (contract.shared) {
            basketTag = '<span class="basket-tag shared">Shared</span>';
        } else if (contract.in_our_5) {
            basketTag = '<span class="basket-tag our-5">Our 5</span>';
        } else if (contract.in_alek_9) {
            basketTag = '<span class="basket-tag alek-9">Alek\'s 9</span>';
        }

        const close = latestData ? latestData.close : null;
        const dayChange = (latestData && prevData && !prevData.missing) 
            ? ((latestData.close - prevData.close) / prevData.close * 100).toFixed(2) 
            : null;
        const vsNov20 = latestData ? latestData.pct_from_nov20 : null;
        const vsNov3 = latestData ? latestData.pct_from_nov3 : null;
        const iv = latestData ? latestData.iv_computed : null;
        const dte = latestData ? latestData.days_to_expiry : null;
        const volume = latestData ? latestData.volume : null;
        const isZeroVolume = latestData && latestData.zero_volume_flag;

        return `
            <tr>
                <td>${contract.label}</td>
                <td>${basketTag}</td>
                <td class="numeric">${close !== null ? '$' + close.toFixed(2) : '--'}</td>
                <td class="numeric ${dayChange !== null ? (dayChange >= 0 ? 'positive' : 'negative') : ''}">
                    ${dayChange !== null ? (dayChange >= 0 ? '+' : '') + dayChange + '%' : '--'}
                </td>
                <td class="numeric ${vsNov20 !== null ? (vsNov20 >= 0 ? 'positive' : 'negative') : ''}">
                    ${vsNov20 !== null ? (vsNov20 >= 0 ? '+' : '') + vsNov20.toFixed(2) + '%' : '--'}
                </td>
                <td class="numeric ${vsNov3 !== null ? (vsNov3 >= 0 ? 'positive' : 'negative') : ''}">
                    ${vsNov3 !== null ? (vsNov3 >= 0 ? '+' : '') + vsNov3.toFixed(2) + '%' : '--'}
                </td>
                <td class="numeric">${iv !== null ? iv.toFixed(2) + '%' : '--'}</td>
                <td class="numeric">${dte !== null ? dte : '--'}</td>
                <td class="numeric ${isZeroVolume ? 'zero-volume' : ''}">
                    ${volume !== null ? volume.toLocaleString() : '--'}
                    ${isZeroVolume ? ' ⚠' : ''}
                </td>
            </tr>
        `;
    }).join('');
}

function attachEventListeners() {
    document.querySelectorAll('.basket-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.basket-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            renderContractPills();
            renderMainChart();
        });
    });

    document.getElementById('metricSelect').addEventListener('change', renderMainChart);
    document.getElementById('overlayNVDA').addEventListener('change', renderMainChart);
    document.getElementById('overlaySP500').addEventListener('change', renderMainChart);
    document.getElementById('basketMetricSelect').addEventListener('change', renderBasketChart);
    document.getElementById('tableFilterSelect').addEventListener('change', renderContractsTable);

    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', () => {
            const sortKey = th.dataset.sort;
            sortTable(sortKey);
        });
    });
}

let currentSort = { key: null, ascending: true };

function sortTable(key) {
    if (currentSort.key === key) {
        currentSort.ascending = !currentSort.ascending;
    } else {
        currentSort.key = key;
        currentSort.ascending = true;
    }

    const filterKey = document.getElementById('tableFilterSelect').value;
    const contracts = filterKey === 'all_13' 
        ? [...dashboardData.contracts] 
        : dashboardData.contracts.filter(c => 
            filterKey === 'our_5' ? c.in_our_5 : c.in_alek_9
        );

    const latestDate = dashboardData.metadata.window.end;

    contracts.sort((a, b) => {
        const aData = a.series.find(d => d.date === latestDate && !d.missing);
        const bData = b.series.find(d => d.date === latestDate && !d.missing);

        let aVal, bVal;

        switch(key) {
            case 'label':
                aVal = a.label;
                bVal = b.label;
                break;
            case 'close':
                aVal = aData ? aData.close : -Infinity;
                bVal = bData ? bData.close : -Infinity;
                break;
            case 'dayChange':
                const aPrev = a.series[a.series.findIndex(d => d.date === latestDate) - 1];
                const bPrev = b.series[b.series.findIndex(d => d.date === latestDate) - 1];
                aVal = (aData && aPrev && !aPrev.missing) ? ((aData.close - aPrev.close) / aPrev.close) : -Infinity;
                bVal = (bData && bPrev && !bPrev.missing) ? ((bData.close - bPrev.close) / bPrev.close) : -Infinity;
                break;
            case 'vsNov20':
                aVal = aData ? (aData.pct_from_nov20 || -Infinity) : -Infinity;
                bVal = bData ? (bData.pct_from_nov20 || -Infinity) : -Infinity;
                break;
            case 'vsNov3':
                aVal = aData ? (aData.pct_from_nov3 || -Infinity) : -Infinity;
                bVal = bData ? (bData.pct_from_nov3 || -Infinity) : -Infinity;
                break;
            case 'iv':
                aVal = aData ? (aData.iv_computed || -Infinity) : -Infinity;
                bVal = bData ? (bData.iv_computed || -Infinity) : -Infinity;
                break;
            case 'dte':
                aVal = aData ? aData.days_to_expiry : -Infinity;
                bVal = bData ? bData.days_to_expiry : -Infinity;
                break;
            case 'volume':
                aVal = aData ? aData.volume : -Infinity;
                bVal = bData ? bData.volume : -Infinity;
                break;
            default:
                return 0;
        }

        if (typeof aVal === 'string') {
            return currentSort.ascending 
                ? aVal.localeCompare(bVal) 
                : bVal.localeCompare(aVal);
        } else {
            return currentSort.ascending ? aVal - bVal : bVal - aVal;
        }
    });

    dashboardData.contracts = contracts;
    renderContractsTable();
}

document.addEventListener('DOMContentLoaded', loadData);
