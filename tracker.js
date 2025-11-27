/* tracker.js
 A lightweight time tracker webapp with start/stop, localStorage persistence, CSV export
*/
(function(){
  const STORAGE_KEY = 'tmr:logs:v1';

  // Helpers
  function $(sel, root = document) { return root.querySelector(sel); }
  function $all(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }
  function formatDuration(ms) {
    const sec = Math.floor(ms / 1000);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }
  function nowISO(){ return new Date().toISOString(); }
  function nowMillis(){ return Date.now(); }

  // Data
  let logs = [];
  let running = null; // running log id

  // Load/save
  function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify({logs, running})); }
  function load(){ const raw = localStorage.getItem(STORAGE_KEY); if(!raw) return; try{ const parsed = JSON.parse(raw); if(parsed.logs) logs = parsed.logs; if(parsed.running) running = parsed.running; // make sure running id belongs to a real log
      if(running && !logs.find(l=>l.id === running)) running = null; }catch(e){} }
  // Try to detect API availability
  let apiAvailable = false;
  async function detectApi(){ try{ const resp = await fetch('/api/ping'); apiAvailable = resp.ok; }catch(e){ apiAvailable = false; } return apiAvailable; }

  // Sync local data with server using updated_at timestamps
  async function syncWithServer(){ if(!apiAvailable) return false; try{
      const payload = { logs: logs.map(l => ({ id: l.id, start: l.start, end: l.end || null, note: l.note || '', placeId: l.placeId || null, created_at: l.created_at || Math.floor(Date.now()/1000), updated_at: l.updated_at || Math.floor(Date.now()/1000) })), places: places.map(p => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, created_at: p.created_at || Math.floor(Date.now()/1000), updated_at: p.updated_at || Math.floor(Date.now()/1000) })) };
      const resp = await fetch('/api/sync', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if(!resp.ok) return false; const data = await resp.json();
      if(data.logs){ logs = data.logs.map(l => ({ id: l.id, start: l.start, end: l.end || null, note: l.note || '', placeId: l.placeId || null, created_at: l.created_at || null, updated_at: l.updated_at || null })); }
      if(data.places){ places = data.places.map(p => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, created_at: p.created_at || null, updated_at: p.updated_at || null })); savePlaces(); populatePlaceSelects(); populatePlacesList(); }
      save(); render();
      return true;
  }catch(e){ console.warn('syncWithServer failed', e.message); return false; } }

  // UI Elements
  const root = document.body;
  const timerValue = $('#timerValue');
  const toggleBtn = $('#btnToggle'); // deprecated but kept for compatibility
  const startBtn = $('#btnStart');
  const stopBtn = $('#btnStop');
  const noteInput = $('#noteInput');
  const entriesBody = $('#entriesBody');
  const totalToday = $('#totalToday');
  const exportBtn = $('#btnExport');
  const clearBtn = $('#btnClear');
  const filterDate = $('#filterDate');
  const totalAllEl = $('#totalAll');
  const exportAllBtn = $('#btnExportAll');
  const exportFilteredBtn = $('#btnExportFiltered');
  const exportRunningBtn = $('#btnExportRunning');
  const addEntryBtn = $('#btnAddEntry');
  const importFileInput = $('#importFile');
  const importBtn = $('#btnImport');
  const entryModalEl = document.getElementById('entryModal');
  const entryStart = $('#entryStart');
  const entryEnd = $('#entryEnd');
  const entryNote = $('#entryNote');
  const entrySaveBtn = $('#entrySaveBtn');
  const entryModal = entryModalEl ? new bootstrap.Modal(entryModalEl, {}) : null;
  const openCountEl = $('#openCount');
  const placeSelect = $('#placeSelect');
    const timerPlaceEl = $('#timerPlace');
  const btnManagePlaces = $('#btnManagePlaces');
  const entryPlaceSelect = $('#entryPlaceSelect');
  const placesModalEl = document.getElementById('placesModal');
  const placesModal = placesModalEl ? new bootstrap.Modal(placesModalEl, {}) : null;
  const btnAddPlace = $('#btnAddPlace');
  const newPlaceName = $('#newPlaceName');
  const placesList = $('#placesList');
  const fabBtn = $('#fabBtn');

  // Create a new log
  function startLog(note){
    // If another session is running, close it first
    if (running) {
      const rentry = logs.find(l=>l.id === running);
      if (rentry) rentry.end = new Date().toISOString();
      running = null;
    }
    const id = Math.random().toString(36).slice(2,11);
    const placeId = (placeSelect && placeSelect.value) || null;
    const now = Math.floor(Date.now()/1000);
    const entry = { id, start: nowISO(), end: null, note: note||'', placeId, created_at: now, updated_at: now };
    logs.unshift(entry);
    running = id;
    save();
    render();
    if(apiAvailable){ fetch('/api/logs', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(entry) }).catch(()=>{}); }
  }

  function stopLog(){
    if(!running) return;
    const entry = logs.find(l=>l.id === running);
    if(!entry) { running = null; save(); return; }
    entry.end = nowISO();
    entry.updated_at = Math.floor(Date.now()/1000);
    running = null;
    save();
    render();
    if(apiAvailable){ fetch(`/api/logs/${entry.id}`, { method:'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(entry) }).catch(()=>{}); }
  }

  function deleteLog(id){ logs = logs.filter(l=>l.id !== id); if(running === id) running = null; save(); render(); if(apiAvailable){ deleteLogServer(id); } }
  // delete to server
  async function deleteLogServer(id){ try{ const resp = await fetch(`/api/logs/${id}`, { method: 'DELETE' }); return resp.ok; }catch(e){ return false; } }

  function editLog(id, data){ const entry = logs.find(l=>l.id === id); if(!entry) return; Object.assign(entry, data); save(); render(); }

  // Export CSV
  function exportCSV(scope = 'all'){
    let subset = [];
    const filter = filterDate.value || '';
    if(scope === 'all') subset = logs.slice();
    else if(scope === 'filtered') subset = logs.filter(l => !filter || l.start.slice(0,10) === filter);
    else if(scope === 'running') subset = logs.filter(l => !l.end);

    const rows = [['Start','End','Duration','Note','Place']];
    for(const l of subset){
      const start = l.start;
      const end = l.end || '';
      const dur = (l.end) ? formatDuration(new Date(l.end)-new Date(l.start)) : formatDuration(Date.now() - new Date(l.start));
      const place = (places.find(p=>p.id === l.placeId) || {});
      rows.push([start, end, dur, (l.note||''), place.name || '']);
    }
    const csv = rows.map(r=>r.map(c => '"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
    const blob = new Blob([csv],{type:'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `time-logs-${scope}-${new Date().toISOString().slice(0,10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  // UI renderers
  function render(){
    // Update running status
    const rentry = logs.find(l=>l.id === running);
    if(rentry){
      // disable start, enable stop
      if(startBtn){ startBtn.disabled = true; startBtn.classList.add('disabled'); }
      if(stopBtn){ stopBtn.disabled = false; stopBtn.classList.remove('disabled'); }
      if(toggleBtn){ toggleBtn.innerText = 'Stop'; toggleBtn.classList.add('btn-danger'); toggleBtn.classList.remove('btn-accent'); }
    }else{
      if(startBtn){ startBtn.disabled = false; startBtn.classList.remove('disabled'); }
      if(stopBtn){ stopBtn.disabled = true; stopBtn.classList.add('disabled'); }
      if(toggleBtn){ toggleBtn.innerText = 'Start'; toggleBtn.classList.remove('btn-danger'); toggleBtn.classList.add('btn-accent'); }
    }

    // Timer value - show elapsed since start
    if(rentry){ timerValue.innerText = formatDuration(nowMillis() - new Date(rentry.start).getTime()); }
    else timerValue.innerText = '00:00:00';
    // Timer current place
    if(timerPlaceEl){ const curPlace = rentry ? places.find(p=>p.id==rentry.placeId) : (placeSelect ? places.find(p=>p.id===placeSelect.value) : null); timerPlaceEl.innerText = curPlace ? curPlace.name : '—'; }

    // Filter by date
    const filter = filterDate.value || '';
    const todayISO = new Date().toISOString().slice(0,10);
    const filtered = logs.filter(l=>{
      if(!filter) return true;
      const s = l.start.slice(0,10);
      return s === filter;
    });

    // Render table
    entriesBody.innerHTML = '';
    if(filtered.length === 0){
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; td.className = 'empty text-center p-4'; td.innerText = 'No entries yet'; tr.appendChild(td); entriesBody.appendChild(tr);
    }
    for(const l of filtered){
      const tr = document.createElement('tr');
      const start = new Date(l.start); const end = l.end ? new Date(l.end) : null;
      const dur = end ? formatDuration(end - start) : (l.id === running ? formatDuration(nowMillis() - start.getTime()) : '—');
      const place = (typeof places !== 'undefined') ? (places.find(p=>p.id === l.placeId) || null) : null;
      tr.innerHTML = `
        <td class='muted small'>${start.toLocaleString()}</td>
        <td class='muted small'>${end ? end.toLocaleString() : '—'}</td>
        <td>${dur}</td>
        <td>${l.note ? `<span class='chip'>${escapeHtml(l.note)}</span>` : ''}${place ? ` <span class='muted small'>@${escapeHtml(place.name)}</span>` : ''}</td>
        <td class='text-end'>
          <button class='btn btn-sm btn-transparent icon-btn edit' data-id='${l.id}' title='Edit' data-bs-toggle='tooltip' aria-label='Edit entry'>✏️</button>
          <button class='btn btn-sm btn-transparent icon-btn del' data-id='${l.id}' title='Delete' data-bs-toggle='tooltip' aria-label='Delete entry'>🗑️</button>
        </td>
      `;
      entriesBody.appendChild(tr);
    }

    // Total today
    const todayLogs = logs.filter(l=> l.start.slice(0,10) === (filter || todayISO));
    let total = 0;
    for(const l of todayLogs){ if(l.end) total += (new Date(l.end) - new Date(l.start)); else if(l.id === running) total += (Date.now() - new Date(l.start)); }
    totalToday.innerText = formatDuration(total);
    // open sessions count
    const openCount = logs.filter(l => !l.end).length;
    if(openCountEl) openCountEl.innerText = openCount;
    // Total all
    let totalAll = 0;
    for(const l of logs){ if(l.end) totalAll += (new Date(l.end) - new Date(l.start)); else if(l.id === running) totalAll += (Date.now() - new Date(l.start)); }
    totalAllEl.innerText = formatDuration(totalAll);
  }

  // Utility to convert ISO string to datetime-local string (no seconds)
  function toInputDateTimeLocal(iso){ if(!iso) return ''; const d = new Date(iso); const pad=(n)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }

  // Add or edit entries via modal
  let editingId = null;
  function openEntryModal(id){
    if(!entryModal) return;
    editingId = id || null;
    if(id){
      const l = logs.find(x=>x.id === id);
      entryStart.value = toInputDateTimeLocal(l.start);
      entryEnd.value = l.end ? toInputDateTimeLocal(l.end) : '';
      entryNote.value = l.note || '';
      if(entryPlaceSelect) entryPlaceSelect.value = l.placeId || '';
    } else {
      entryStart.value = toInputDateTimeLocal(new Date().toISOString());
      entryEnd.value = '';
      entryNote.value = '';
      if(entryPlaceSelect) entryPlaceSelect.value = '';
    }
    entryModal.show();
  }

  function saveEntryFromModal(){
    const s = entryStart.value; const e = entryEnd.value; const note = entryNote.value;
    if(!s){ alert('Please set a valid start time'); return; }
    const siso = new Date(s).toISOString();
    const eiso = e ? new Date(e).toISOString() : null;
    // if we're creating or editing an open entry ensure only one running session exists
    if (eiso === null) {
      if (running && running !== editingId) {
        if (!confirm('There is an active session currently. Close it and continue?')) return;
        const rentry = logs.find(l => l.id === running);
        if (rentry) rentry.end = new Date().toISOString();
        running = null;
      }
    }
    const placeIdForEntry = (entryPlaceSelect && entryPlaceSelect.value) || null;
    const now = Math.floor(Date.now()/1000);
    if(editingId){
      editLog(editingId, { start: siso, end: eiso, note, placeId: placeIdForEntry });
      const e = logs.find(l => l.id === editingId);
      if(e) e.updated_at = Math.floor(Date.now()/1000);
      if(apiAvailable){ fetch(`/api/logs/${editingId}`, { method:'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ start: siso, end: eiso, note, placeId: placeIdForEntry }) }).catch(()=>{}); }
      // if we just set an end for the running entry, clear running
      if (editingId === running && eiso) running = null;
      // if we set end=null, ensure editingId is marked as running
      if (eiso === null) running = editingId;
    }
    else {
      const id = Math.random().toString(36).slice(2,11);
      const now = Math.floor(Date.now()/1000);
      logs.unshift({ id, start: siso, end: eiso, note, placeId: placeIdForEntry, created_at: now, updated_at: now });
      if(apiAvailable){ fetch('/api/logs', { method:'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ id, start: siso, end: eiso, note, placeId: placeIdForEntry }) }).catch(()=>{}); }
      if (eiso === null) running = id;
      save(); render();
    }
    entryModal.hide();
  }

  function escapeHtml(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

  // Places management (module-scope)
  let places = [];
  let placesMap = null;
  let placesMapMarker = null;
  let userLocation = null; // { lat, lng }
  let userLocationMarker = null;
  function loadPlaces(){ try{ places = window.placesManager.loadPlaces() || []; }catch(e){ places = []; } }
  function savePlaces(){ window.placesManager.savePlaces(places); }
  function populatePlaceSelects(){ if(placeSelect){ placeSelect.innerHTML = '<option value="">No place</option>'; for(const p of places){ const opt = document.createElement('option'); opt.value=p.id; opt.innerText=p.name; placeSelect.appendChild(opt); }} if(entryPlaceSelect){ entryPlaceSelect.innerHTML = '<option value="">No place</option>'; for(const p of places){ const opt = document.createElement('option'); opt.value=p.id; opt.innerText=p.name; entryPlaceSelect.appendChild(opt); }} }
  function populatePlacesList(){ if(!placesList) return; placesList.innerHTML = ''; for(const p of places){ const item = document.createElement('div'); item.className = 'list-group-item list-group-item-action d-flex justify-content-between align-items-center'; item.dataset.id = p.id; item.innerHTML = `<div>${escapeHtml(p.name)}<div class='muted small'>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div></div><div><button data-id='${p.id}' class='btn btn-sm btn-outline-light me-1 place-edit'>Edit</button><button data-id='${p.id}' class='btn btn-sm btn-outline-light place-del'>Delete</button></div>`; placesList.appendChild(item); } }
  function initPlacesMap(){
    if(!placesModalEl) return;
    if(placesMap) return;
    const el = document.getElementById('placesMap'); if(!el) return;
    placesMap = L.map(el).setView([0,0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(placesMap);
    for(const p of places){ L.marker([p.lat, p.lng]).addTo(placesMap).bindPopup(p.name); }
    placesMap.on('click', (ev)=>{ if(placesMapMarker) placesMap.removeLayer(placesMapMarker); placesMapMarker = L.marker(ev.latlng).addTo(placesMap); });
    // If we have user location, show a faint marker and center the map
    if(userLocation){
      const ll = L.latLng(userLocation.lat, userLocation.lng);
      userLocationMarker = L.marker(ll, { opacity: 0.9 }).addTo(placesMap).bindPopup('You are here');
      placesMap.setView(ll, 13);
    }
  }
  function openPlacesModal(){ loadPlaces(); populatePlaceSelects(); populatePlacesList(); initPlacesMap(); if(placesMap) setTimeout(()=>placesMap.invalidateSize(),200); if(placesModal) placesModal.show(); }
  function addPlace(name, lat, lng){ if(!name || !lat || !lng) return; const id = window.placesManager.addPlace(name, lat, lng); loadPlaces(); populatePlaceSelects(); populatePlacesList(); if(placesMap){ L.marker([lat,lng]).addTo(placesMap).bindPopup(name); placesMap.setView([lat,lng], 13); } return id; }
  function deletePlaceId(id){ window.placesManager.deletePlace(id); loadPlaces(); populatePlaceSelects(); populatePlacesList(); }

  // Wire events
  function wire(){
    // initialize places on startup
    loadPlaces(); populatePlaceSelects(); populatePlacesList();
    // detect API and if present, sync places and logs
    detectApi().then(av => {
      if(av){
        // do a proper sync with merge support
        syncWithServer();
      } else {
        // if no server, use local storage only
        loadPlaces(); populatePlaceSelects(); populatePlacesList();
      }
    });
    // Request geolocation once when opening the modal or on load - store for later
    if(navigator.geolocation){
      navigator.geolocation.getCurrentPosition((pos) => {
        userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        // if map is initialized, update the marker
        if(placesMap){
          if(userLocationMarker) placesMap.removeLayer(userLocationMarker);
          const ll = L.latLng(userLocation.lat, userLocation.lng);
          userLocationMarker = L.marker(ll, { opacity: 0.9 }).addTo(placesMap).bindPopup('You are here');
        }
      }, (err) => { console.warn('Geolocation not available:', err && err.message); }, { enableHighAccuracy: true, timeout: 8000 });
    }
    // Manage Places open
    if(btnManagePlaces) btnManagePlaces.addEventListener('click', ()=> openPlacesModal());
    // Add place button in modal - use coordinates from map or not, and sync to server if available
    if(btnAddPlace) btnAddPlace.addEventListener('click', async ()=>{
      const name = (newPlaceName && newPlaceName.value) || '';
      if(!name){ alert('Please enter a name for the place'); return; }
      let lat = null, lng = null;
      if(placesMapMarker){
        const latlng = placesMapMarker.getLatLng();
        lat = latlng.lat; lng = latlng.lng;
      } else if(userLocation){
        if(confirm('No marker placed on map. Use your current location?')){
          lat = userLocation.lat; lng = userLocation.lng;
        } else {
          return;
        }
      } else {
        alert('Please click on the map to choose coordinates or use "Use my location" button to enable geolocation.');
        return;
      }
      // If online, sync to server and use server id/timestamps
      if(apiAvailable){
        try{
          const resp = await window.placesManager.addPlaceServer(name, lat, lng);
          if(resp && resp.id){
            window.placesManager.addPlace(resp.name, resp.lat, resp.lng, resp.id, resp.created_at, resp.updated_at);
            loadPlaces(); populatePlaceSelects(); populatePlacesList();
            if(newPlaceName) newPlaceName.value = '';
            if(placesMapMarker){ placesMap.removeLayer(placesMapMarker); placesMapMarker = null; }
            return;
          }
        }catch(e){ console.warn('failed to add place to server', e); }
      }
      // Fallback: local only
      addPlace(name, lat, lng);
      newPlaceName.value = '';
      if(placesMapMarker){ placesMap.removeLayer(placesMapMarker); placesMapMarker = null; }
    });
    // Places list actions: edit/delete
    if(placesList) placesList.addEventListener('click', (ev)=>{ const btn = ev.target.closest('button'); if(btn){ const id = btn.dataset.id; if(btn.classList.contains('place-del')){ if(confirm('Delete this place?')) { deletePlaceId(id); if(apiAvailable){ fetch(`/api/places/${id}`, { method:'DELETE' }).catch(()=>{}); } } } if(btn.classList.contains('place-edit')){ const p = places.find(x=>x.id===id); const name = prompt('Rename place', p.name || ''); if(name !== null && name.trim() !== ''){ window.placesManager.updatePlace(id, { name }); if(apiAvailable){ fetch(`/api/places/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name, lat: p.lat, lng: p.lng }) }).catch(()=>{}); } loadPlaces(); populatePlaceSelects(); populatePlacesList(); } } } else { const li = ev.target.closest('.list-group-item'); if(li && li.dataset && li.dataset.id){ const id = li.dataset.id; if(placeSelect) placeSelect.value = id; } } });
    
    // Wire the 'Use my location' button
    const btnUseMyLocation = document.getElementById('btnUseMyLocation');
    if(btnUseMyLocation){ btnUseMyLocation.addEventListener('click', ()=>{
      if(!placesMap) initPlacesMap();
      if(userLocation){
        const ll = L.latLng(userLocation.lat, userLocation.lng);
        if(userLocationMarker){ placesMap.removeLayer(userLocationMarker); }
        userLocationMarker = L.marker(ll).addTo(placesMap).bindPopup('Your location').openPopup();
        // set the editable marker to this point as well
        if(placesMapMarker) placesMap.removeLayer(placesMapMarker);
        placesMapMarker = L.marker(ll).addTo(placesMap);
        placesMap.setView(ll, 15);
      } else {
        if(navigator.geolocation){
          navigator.geolocation.getCurrentPosition((pos)=>{
            userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            const ll = L.latLng(userLocation.lat, userLocation.lng);
            if(userLocationMarker) placesMap.removeLayer(userLocationMarker);
            userLocationMarker = L.marker(ll).addTo(placesMap).bindPopup('Your location').openPopup();
            if(placesMapMarker) placesMap.removeLayer(placesMapMarker);
            placesMapMarker = L.marker(ll).addTo(placesMap);
            placesMap.setView(ll, 15);
          }, (err)=>{ alert('Unable to locate you: ' + (err && err.message)); }, { enableHighAccuracy:true });
        } else {
          alert('Geolocation not supported in this browser');
        }
      }
    });
    }
    
    // Bootstrap tooltips
    const tipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tipTriggerList.map(function (el) { return new bootstrap.Tooltip(el); });

    // Start/Stop buttons
    if(startBtn) startBtn.addEventListener('click', ()=>{ startLog(noteInput.value); });
    if(stopBtn) stopBtn.addEventListener('click', ()=>{ stopLog(); });
    // Backward compatibility: toggleBtn
    if(toggleBtn) toggleBtn.addEventListener('click', ()=>{ if(running) stopLog(); else startLog(noteInput.value); });
    // Export
    if(exportAllBtn) exportAllBtn.addEventListener('click', ()=> exportCSV('all'));
    if(exportFilteredBtn) exportFilteredBtn.addEventListener('click', ()=> exportCSV('filtered'));
    if(exportRunningBtn) exportRunningBtn.addEventListener('click', ()=> exportCSV('running'));
    clearBtn.addEventListener('click', ()=>{
      if(!confirm('Clear all logs?')) return; logs=[]; running=null; save(); render();
    });

    // Delegated table actions
    entriesBody.addEventListener('click', (ev)=>{
      const target = ev.target.closest('button'); if(!target) return; const id = target.dataset.id; if(target.classList.contains('del')){ if(confirm('Delete this entry?')) deleteLog(id); }
      if(target.classList.contains('edit')){ openEntryModal(id); }
    });

    // Delegated placements actions for tooltips: re-enable tooltips after table changes
    const refreshTooltips = ()=>{ const triggers = document.querySelectorAll('[data-bs-toggle="tooltip"]'); triggers.forEach(t => new bootstrap.Tooltip(t)); };
    // re-initialize tooltips when table changes
    const observer = new MutationObserver((mutations)=>{ refreshTooltips(); });
    observer.observe(entriesBody, { childList: true, subtree: true });

    // Filter change
    filterDate.addEventListener('change', ()=> render());

    // keyboard shortcut: Space to toggle start/stop (except when typing in inputs)
    document.addEventListener('keydown', (ev)=>{
      if(ev.code === 'Space' || ev.key === ' ') {
        const active = document.activeElement; if(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
        ev.preventDefault(); if(running) stopLog(); else startLog(noteInput.value);
      }
    });

    // Add entry button -> modal
    if(addEntryBtn) addEntryBtn.addEventListener('click', ()=> openEntryModal());
    if(entrySaveBtn) entrySaveBtn.addEventListener('click', ()=> saveEntryFromModal());
    if(importBtn && importFileInput) importBtn.addEventListener('click', () => handleImportFile());

    // live timer update
    setInterval(()=>{ if(running) render(); }, 1000);

    // periodic background sync when API is available
    setInterval(()=>{ if(apiAvailable) syncWithServer(); else detectApi().then(av => { if(av){ apiAvailable = true; syncWithServer(); } }); }, 60*1000);

    // Enter to start/stop quick action when focused in note
    noteInput.addEventListener('keydown', (ev)=>{
      if(ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault(); if(running) stopLog(); else startLog(noteInput.value);
      }
    });
  }

  async function handleImportFile(){
    if(!importFileInput || !importFileInput.files || importFileInput.files.length === 0) { alert('Please select a file to import'); return; }
    const file = importFileInput.files[0];
    const text = await file.text();
    try{
      if(file.type.includes('json') || file.name.endsWith('.json')){
        const j = JSON.parse(text);
        // expect array of logs or wrapper
        const arr = Array.isArray(j) ? j : (j.logs || []);
        arr.forEach(a => { const id = a.id || Math.random().toString(36).slice(2,11); logs.unshift({ id, start: a.start, end: a.end || null, note: a.note || '', placeId: a.placeId || null }); if(apiAvailable){ fetch('/api/logs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ id, start: a.start, end: a.end || null, note: a.note || '', placeId: a.placeId || null })}).catch(()=>{}); } });
        save(); render(); alert('Imported ' + arr.length + ' entries');
      } else {
        // try CSV: parse simple start,end,duration(note ignored),note,place
        const lines = text.split(/\r?\n/).filter(Boolean);
        if(lines.length <= 1){ alert("CSV doesn't appear to contain rows"); return; }
        const headers = lines.shift().split(',').map(h=>h.replace(/["\s]/g,''));
        const arr = lines.map(l => { const parts = l.split(','); const obj = {}; headers.forEach((h,i)=>obj[h]=parts[i]?.replace(/^"|"$/g,'')||''); return obj; });
        arr.forEach(a => { const id = Math.random().toString(36).slice(2,11); logs.unshift({ id, start: a.Start || a.start, end: a.End || a.end || null, note: a.Note || a.note || '', placeId: null }); if(apiAvailable){ fetch('/api/logs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ id, start: a.Start || a.start, end: a.End || a.end || null, note: a.Note || a.note || '', placeId: null })}).catch(()=>{}); } });
        save(); render(); alert('Imported ' + arr.length + ' records from CSV');
      }
    }catch(e){ alert('Failed to import: ' + e.message); }
  }

  // Floating Action Button: toggle start/stop (mobile quick action)
  if(fabBtn){ fabBtn.addEventListener('click', ()=>{ if(running) stopLog(); else startLog(noteInput.value); }); }

  // Startup
  function init(){ load(); // if running persisted, ensure it's set
    document.documentElement.classList.add('h-100'); document.body.classList.add('tracker');
    loadPlaces();
    wire(); render();
  }

  // Expose for console debug
  window.__tracker = { startLog, stopLog, logs, render };
  init();

  function initializeMapCenteredOnThailand() {
    if (!placesMap) {
      const el = document.getElementById('placesMap');
      if (el) {
        placesMap = L.map(el).setView([15.8700, 100.9925], 6); // Coordinates for Thailand
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(placesMap);
      }
    }
  }

  function saveCurrentLocationAsWorkplace() {
    if (!userLocation) {
      alert('Unable to save location. Please enable geolocation.');
      return;
    }

    const workplaceName = prompt('Enter a name for your workplace:', 'My Workplace');
    if (!workplaceName) {
      alert('Workplace name is required.');
      return;
    }

    addPlace(workplaceName, userLocation.lat, userLocation.lng);
    alert('Workplace saved successfully!');
  }

  // Initialize the map centered on Thailand
  initializeMapCenteredOnThailand();

  // Add a button to save the current location as a workplace
  const btnSaveWorkplace = document.getElementById('btnSaveWorkplace');
  if (btnSaveWorkplace) {
    btnSaveWorkplace.addEventListener('click', saveCurrentLocationAsWorkplace);
  }

  function searchCurrentLocation() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const ll = L.latLng(userLocation.lat, userLocation.lng);
          if (placesMap) {
            placesMap.setView(ll, 15);
            if (userLocationMarker) {
              placesMap.removeLayer(userLocationMarker);
            }
            userLocationMarker = L.marker(ll, { opacity: 0.9 }).addTo(placesMap).bindPopup('You are here').openPopup();
          }
        },
        (err) => {
          alert('Unable to locate you: ' + (err && err.message));
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      alert('Geolocation is not supported by your browser.');
    }
  }

  // Add a button to search for the current location
  const btnSearchLocation = document.getElementById('btnSearchLocation');
  if (btnSearchLocation) {
    btnSearchLocation.addEventListener('click', searchCurrentLocation);
  }
})();
