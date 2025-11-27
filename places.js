/* places.js
 Manage list of workplace places in localStorage and provide helpers for UI
*/
(function(){
  const KEY = 'tmr:places:v1';
  function loadPlaces(){ try{ const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : []; }catch(e){ return []; } }
  function savePlaces(pl){ localStorage.setItem(KEY, JSON.stringify(pl || [])); }
  function addPlace(name, lat, lng, idIn, createdAt, updatedAt){ const places = loadPlaces(); const id = idIn || Math.random().toString(36).slice(2,10); const now = Math.floor(Date.now()/1000); const created = createdAt || now; const updated = updatedAt || now; places.push({ id, name, lat, lng, created_at: created, updated_at: updated }); savePlaces(places); return id; }
  // sync to server if present
  async function addPlaceServer(name, lat, lng){ try{ const resp = await fetch('/api/places', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ name, lat, lng, created_at: Math.floor(Date.now()/1000), updated_at: Math.floor(Date.now()/1000) }) }); if(resp.ok){ const data = await resp.json(); return data; } }catch(e){} return null; }
  function updatePlace(id, data){ const places = loadPlaces(); const p = places.find(x=>x.id===id); if(p) { Object.assign(p, data); p.updated_at = Math.floor(Date.now()/1000); } savePlaces(places); }
  function deletePlace(id){ let places = loadPlaces(); places = places.filter(p=>p.id!==id); savePlaces(places); }
  window.placesManager = { loadPlaces, savePlaces, addPlace, updatePlace, deletePlace, addPlaceServer };
})();
