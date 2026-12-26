// Merge by stable IDs. A conflicting field stays local until the operator chooses.
function same(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && same(a[k],b[k]));
}

function mergeLibrary(base, local, remote, preferLocal = true) {
  const conflicts = [];
  const conflict = (path,a,b) => {
    conflicts.push(path);
    return preferLocal ? a : b;
  };
  function merge(old, mine, theirs, path, key) {
    if (same(mine,theirs) || same(old,theirs)) return mine;
    if (same(old,mine)) return theirs;
    if (key === 'updated') return Math.max(mine || 0, theirs || 0);
    if (['folders','rundowns','stories'].includes(key) && [old,mine,theirs].every(Array.isArray)) {
      const index = list => new Map(list.map(item => [item.id,item]));
      const [before,ours,other] = [old,mine,theirs].map(index);
      const result = new Map();
      for (const id of new Set([...before.keys(),...ours.keys(),...other.keys()])) {
        const item = ours.get(id) || other.get(id) || before.get(id);
        const name = item.data?.name || item.name || item.slug || id;
        const merged = merge(before.get(id),ours.get(id),other.get(id),path+' / '+name,'item');
        if (merged !== undefined) result.set(id,merged);
      }
      const order = map => [...map.keys()].filter(id => before.has(id) && ours.has(id) && other.has(id));
      const a = order(before), b = order(ours), c = order(other);
      const prefer = same(a,b) ? other : same(a,c) || same(b,c) ? ours :
        conflict(path+' / order',ours,other);
      const ids = [...prefer.keys()].filter(id => result.has(id));
      for (const map of [ours,other]) {
        let previous = -1;
        for (const id of map.keys()) {
          if (!result.has(id)) continue;
          if (!ids.includes(id)) ids.splice(previous+1,0,id);
          previous = ids.indexOf(id);
        }
      }
      return ids.map(id => result.get(id));
    }
    if (key !== 'production' && [old,mine,theirs].every(v => v && typeof v === 'object' && !Array.isArray(v))) {
      const obj = {};
      for (const k of new Set([...Object.keys(old),...Object.keys(mine),...Object.keys(theirs)])) {
        const value = merge(old[k],mine[k],theirs[k],path+' / '+k,k);
        if (value !== undefined) Object.defineProperty(obj,k,{value,enumerable:true,writable:true,configurable:true});
      }
      return obj;
    }
    return conflict(path,mine,theirs);
  }
  return {library:merge(base,local,remote,'Library','root'),conflicts};
}

function startSync({snapshot, apply, status, initial, readOnly, resolve, access, rejected}) {
  const endpoint = '/.netlify/functions/workspace';
  let base, revision = -1, pending = false, busy = false, timer, paused = false;
  const queueKey = 'rundown-pending-v1';
  let queued;
  if (!readOnly) {
    try { queued = JSON.parse(sessionStorage.getItem(queueKey)); } catch {}
  }
  function checkpoint() {
    if (readOnly || !base) return;
    try {
      if (pending) sessionStorage.setItem(queueKey,JSON.stringify({base,local:snapshot()}));
      else sessionStorage.removeItem(queueKey);
    } catch { status('Local recovery unavailable. Back up your library.'); }
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (!busy && !paused) timer = setTimeout(exchange,delay);
  }
  async function setRole(id,role) {
    if (pending || paused || revision < 0) throw new Error('Wait for changes to sync.');
    const response = await fetch(endpoint,{
      method:'PATCH',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id,role,revision})
    });
    schedule(0);
    if (!response.ok) throw new Error('Role change failed. Refresh and try again.');
  }
  function changed() {
    if (readOnly) return;
    pending = true;
    checkpoint();
    status('Saving…');
    schedule(180);
  }
  async function exchange() {
    if (paused || busy) return;
    busy = true;
    let delay = document.hidden && !readOnly ? 5000 : 1000;
    try {
      const writing = pending && revision >= 0 && !readOnly;
      const sent = writing ? snapshot() : null;
      const response = await fetch(writing ? endpoint : endpoint+'?since='+revision, {
        method:writing?'PUT':'GET', cache:'no-store', signal:AbortSignal.timeout(12000),
        ...(writing ? {headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,library:sent})} : {})
      });
      if (response.status === 401) {
        status('Sign in again to resume sync.'); delay = 10000; return;
      }
      if (response.status === 403 && writing) {
        const data = await response.json();
        if (!data.library) throw new Error('Access denied');
        rejected?.(snapshot());
        access?.(data.access,setRole);
        base = data.library;
        revision = data.revision;
        pending = false;
        apply(base);
        checkpoint();
        status('Edit blocked. Review your saved draft.');
        return;
      }
      if (!response.ok && response.status !== 409) {
        status('Sync failed ('+response.status+'). Changes are pending.'); delay = 5000; return;
      }
      if (response.status !== 204) {
        const data = await response.json();
        if (response.status === 409 && !data.library) {
          delay = 0;
          return;
        }
        if (data.access) access?.(data.access,setRole);
        if (writing && response.ok) {
          revision = data.revision;
          base = sent;
          pending = !same(sent,snapshot());
        } else {
          const remote = data.library;
          let local = snapshot();
          if (!base) {
            base = queued?.base || remote;
            if (queued) local = queued.local;
            else if (!pending) local = initial(remote);
            queued = null;
          }
          let result = readOnly ? {library:remote,conflicts:[]} : mergeLibrary(base,local,remote);
          if (result.conflicts.length) {
            paused = true;
            status('Review conflicting edits');
            resolve(result.conflicts, choice => {
              const resolved = mergeLibrary(base,snapshot(),remote,choice);
              base = remote;
              revision = data.revision;
              apply(resolved.library);
              pending = !same(resolved.library,remote);
              checkpoint();
              paused = false;
              schedule(0);
            });
            if (!same(local,snapshot())) apply(local);
            pending = true;
            checkpoint();
            return;
          }
          revision = data.revision;
          base = remote;
          pending = !readOnly && !same(result.library,remote);
          if (!same(result.library,snapshot()) || readOnly || data.access) apply(result.library);
        }
      }
      checkpoint();
      status(pending ? 'Saving…' : 'Live · synced');
      if (pending) delay = 0;
    } catch {
      status('Disconnected · retrying');
      delay = 3000;
    } finally {
      busy = false;
      schedule(delay);
    }
  }
  window.addEventListener('online',()=>schedule(0));
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) schedule(0);});
  window.addEventListener('beforeunload',event=>{
    if (pending) { event.preventDefault(); event.returnValue = ''; }
  });
  schedule(0);
  return changed;
}
globalThis.startStudioSync = startSync;
