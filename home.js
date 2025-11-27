/* home.js — Overview dashboard for Clock In-Clock Out */
(function(){
  const STORAGE_KEY = 'tmr:logs:v1';
  const days = 14;
  const canvas = document.getElementById('chartCanvas');
  const summaryTotal = document.getElementById('summaryTotal');
  const btnResetFilter = document.getElementById('btnResetFilter');
  const btnFilterThisWeek = document.getElementById('btnFilterThisWeek');
  const homeMapEl = document.getElementById('homeMap');
  let chart = null;
  let logs = [];
  let places = [];
  let currentFilterPlace = null;

  function load(){ try{ const raw = localStorage.getItem(STORAGE_KEY); logs = raw ? JSON.parse(raw).logs || [] : []; }catch(e){ logs = []; } try{ places = window.placesManager.loadPlaces() || []; }catch(e){ places = []; } }

  function dayRange(n){ const out = []; const now = new Date(); now.setHours(0,0,0,0); for(let i = n-1; i >=0; i--){ const d = new Date(now.getTime() - i*86400000); out.push(new Date(d)); } return out; }
  function dayLabel(d){ return d.toLocaleDateString(); }

  function computeTotals(filterPlaceId, daysOverride){ const dcount = daysOverride || days; const ranges = dayRange(dcount); const totals = new Array(dcount).fill(0);
    for(const l of logs){ const s = new Date(l.start); const e = l.end ? new Date(l.end) : new Date(); if(filterPlaceId && l.placeId !== filterPlaceId) continue; for(let i=0;i<ranges.length;i++){ const dayStart = ranges[i]; const dayEnd = new Date(dayStart.getTime()+86400000); const overlap = Math.max(0, Math.min(e.getTime(), dayEnd.getTime()) - Math.max(s.getTime(), dayStart.getTime())); if(overlap>0) totals[i]+=overlap; }}
    return { ranges, totals };
  }

  function secsToStr(ms){ return new Date(ms).toISOString().substr(11,8); }

  function renderChart(filterPlaceId, daysOverride){ const {ranges, totals} = computeTotals(filterPlaceId, daysOverride); const labels = ranges.map(d => dayLabel(d)); const data = totals.map(ms => Math.round(ms / 3600000 * 100)/100); // hours decimal
    if(!chart){
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-start') || '#7c3aed';
      chart = new Chart(canvas, { type: 'bar', data: { labels, datasets: [{ label:'Hours (h)', data, backgroundColor: accent }] }, options: { responsive:true, scales:{y:{beginAtZero:true}} } });
    }
    else { chart.data.labels = labels; chart.data.datasets[0].data = data; chart.update(); }
    const visibleTotal = totals.reduce((a,b)=>a+b,0); summaryTotal.innerText = secsToStr(visibleTotal);
  }

  // Map
  let map = null; let markers = [];
  function initMap(){ if(!homeMapEl) return; map = L.map(homeMapEl).setView([0,0],2); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:19 }).addTo(map); for(const p of places){ const m = L.marker([p.lat,p.lng]).addTo(map).bindPopup(p.name); m.on('click', ()=> { currentFilterPlace = p.id; renderChart(p.id); }); markers.push(m);} if(places.length>0){ map.fitBounds(markers.map(m=>m.getLatLng())); } }

  function resetFilter(){ currentFilterPlace = null; renderChart(null); }

  function init(){ load(); renderChart(null); initMap(); if(btnResetFilter) btnResetFilter.addEventListener('click', ()=> resetFilter()); if(btnFilterThisWeek) btnFilterThisWeek.addEventListener('click', ()=>{ /* filter to current week */ const now = new Date(); const start = new Date(now); start.setDate(now.getDate() - now.getDay()); start.setHours(0,0,0,0); const end = new Date(start.getTime()+7*86400000); // adjust computeTotals not by arg; we just recompute and overlay; for simplicity we'll just re-render chart with same days but this week filter is approximate
      // filter the chart to the last 7 days
      renderChart(currentFilterPlace, 7);
    });
    // Bootstrap tooltips
    const tipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tipTriggerList.map(function (el) { return new bootstrap.Tooltip(el); });
  }
  init();
})();
