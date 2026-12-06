import {meshPreview} from './mesh-preview.js';
import {floorPlanDrawing} from './floor-plan.js';
import {roomMapMesh} from './room-map.js';

const el = id => document.getElementById(id);
const base = '/api/object-scans';
const jobs = new Set(['queued', 'processing']);
const MAX_CORNERS = 24;
const MAX_JPEG = 5 * 1024 * 1024;
let session, settings, busy = false, timer, points = [], preview, displayedMesh;
const priorRoom = {heightMm: 2400, heightSource: 'assumed', items: []};
let shownPlan, shownRoom, mapPreview, mappedScan;
let mapPicking = false, mapPoints = [];
let uploadProgress = '';
let references = [];
const scanPath = (suffix = '') => `${base}/${session.id}${suffix}`;

function scanLink(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('scan', id);
  else url.searchParams.delete('scan');
  return url;
}

async function request(path, method = 'GET', body) {
  const response = await fetch(path, {
    method,
    ...(body === undefined ? {} : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}),
  });
  const data = await response.json();
  if (response.status === 401) throw new Error('Sign in from Projects in the Cubbie3D workbench, then reopen ObjectScan.');
  if (!response.ok) throw new Error(data.error || 'ObjectScan request failed.');
  return data;
}

function errorMessage(message = '') {
  el('error').textContent = message;
  el('error').hidden = !message;
}

function setPoints(indices) {
  points = indices;
  if (!mapPicking) preview?.mark(points);
  el('selection').textContent = `${points.length} of 2 points selected`;
  el('floor-selection').textContent = `${points.length} ${points.length === 1 ? 'corner' : 'corners'} marked`;
  pointControls();
}

function renderReferences() {
  el('reference-list').replaceChildren(...references.map(ref => {
    const li = document.createElement('li');
    li.textContent = `Vertices ${ref.vertices.join('–')}: ${ref.lengthMm} mm`;
    return li;
  }));
  pointControls();
}

function pointControls() {
  el('add-reference').disabled = busy || points.length !== 2 || references.length >= 12;
  el('apply-references').disabled = busy || references.length < 3;
  el('reset-references').disabled = busy || references.length === 0;
  el('apply-scale').disabled = busy || points.length !== 2;
  el('clear-points').disabled = busy || points.length === 0;
  el('create-floor').disabled = busy || points.length < 3;
  el('undo-corner').disabled = el('clear-corners').disabled = busy || points.length === 0;
  el('create-floor').disabled ||= mapPicking;
  el('save-map-item').disabled = busy || mapPoints.length !== 2;
  el('start-map-item').disabled = busy || mapPicking;
  el('cancel-map-item').disabled = busy;
  el('save-room-height').disabled = busy;
  for (const button of el('mapped-items').querySelectorAll('button')) button.disabled = busy;
}

function selectPoint(index) {
  if (busy) return;
  if (mapPicking) {
    if (index === null) {
      el('map-pick-count').textContent = 'Tap closer to a visible vertex. You can zoom in.';
    } else if (!mapPoints.includes(index) || mapPoints.length === 2) {
      mapPoints = mapPoints.length === 2 ? [index] : [...mapPoints, index];
      markMapPoints();
    }
    return;
  }
  const room = session.kind === 'room';
  if (index === null) {
    el(room ? 'floor-selection' : 'selection').textContent = 'Tap closer to a visible vertex. You can zoom in.';
    return;
  }
  if (room) {
    if (points.includes(index)) {
      el('floor-selection').textContent = 'That corner is already marked.';
    } else if (points.length < MAX_CORNERS) {
      setPoints([...points, index]);
    } else {
      el('floor-selection').textContent = `${MAX_CORNERS} corners marked. Undo a corner to add a different one.`;
    }
    return;
  }
  if (points.length === 2) setPoints([index]);
  else if (!points.includes(index)) setPoints([...points, index]);
}

function markMapPoints() {
  preview?.mark(mapPicking ? mapPoints : points);
  el('map-pick-count').textContent = `${mapPoints.length} of 2 points marked`;
  pointControls();
}

function describePicks() {
  const type = el('map-item-form').elements.kind.value;
  el('map-pick-help').textContent = ['door', 'window'].includes(type)
    ? 'Tap the lower corner and opposite upper corner of the opening on the same wall.'
    : 'Tap opposite lower and upper corners that span the item’s width, depth, and height.';
}

function renderRoomMap(plan, map) {
  el('room-map-section').hidden = !plan;
  if (!plan) return;
  mapPreview ??= meshPreview(el('room-map-view'), null, {yaw: -.55, pitch: .61, minPitch: .12, fit: 1.16});
  mapPreview.load(roomMapMesh(plan, map), mappedScan !== session.id);
  mappedScan = session.id;
  const source = {entered: 'entered height', mesh: 'estimate from the scan', assumed: 'default estimate'};
  el('room-height-info').textContent = `Room height ${Math.round(map.heightMm).toLocaleString()} mm · ${source[map.heightSource]}`;
  el('room-height').value = map.heightSource === 'entered' ? map.heightMm : '';
  el('mapped-items').replaceChildren(...map.items.map(item => {
    const row = document.createElement('li');
    const dimensions = [item.widthMm, item.depthMm, item.heightMm]
      .filter(n => n !== undefined).map(n => Math.round(n).toLocaleString()).join(' × ');
    row.textContent = item.name + (item.error ? ` · ${item.error}` : ` · ≈ ${dimensions} mm`);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.textContent = 'Remove';
    button.setAttribute('aria-label', `Remove ${item.name}`);
    button.addEventListener('click', () => updateMap({operation: 'remove', id: item.id}));
    row.append(button);
    return row;
  }));
}

function renderFloorPlan(plan, map) {
  el('floor-output').hidden = !plan;
  if (plan === shownPlan && map === shownRoom) return;
  shownPlan = plan;
  shownRoom = map;
  renderRoomMap(plan, map);
  el('floor-drawing').replaceChildren();
  if (!plan) return;
  const drawing = floorPlanDrawing(plan, map.items);
  el('floor-drawing').append(drawing);
  const svg = new XMLSerializer().serializeToString(floorPlanDrawing(plan, map.items, true));
  el('floor-download').href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  el('floor-area').textContent = `Estimated area ${new Intl.NumberFormat(undefined, {maximumFractionDigits: 2}).format(plan.areaM2)} m²`;
}

function render() {
  el('active').hidden = !session;
  el('availability').hidden = settings?.available !== false;
  if (settings?.available === false) {
    el('availability').textContent = 'You can collect photos now. Reconstruction requires COLMAP on this server.';
  }
  el('new-scan').querySelector('button').disabled = busy || !settings;
  for (const button of el('saved-scans').querySelectorAll('button')) button.disabled = busy;
  if (!session) return;
  const {status, stage, error, photos, mesh, calibration, floorPlan} = session;
  const room = session.kind === 'room';
  el('object-guide').hidden = room;
  el('room-guide').hidden = !room;
  el('calibration').hidden = room;
  el('room-plan').hidden = !room;
  el('scan-name').textContent = session.name;
  const labels = {capturing: 'Collecting photos', queued: 'Waiting for reconstruction',
    processing: stage || 'Reconstructing', failed: error || 'Reconstruction failed', ready: 'Mesh ready'};
  el('status').textContent = uploadProgress || labels[status];
  el('capture').hidden = status !== 'capturing' && status !== 'failed';
  el('result').hidden = status !== 'ready' || displayedMesh !== session.id;
  el('photo-count').textContent = `${photos.length} of ${settings.maxPhotos} photos added · ${settings.minPhotos} minimum`;
  el('process').textContent = status === 'failed' ? 'Retry reconstruction' : 'Reconstruct mesh';
  el('process').disabled = busy || !settings.available || photos.length < settings.minPhotos;
  el('camera').disabled = el('photos').disabled = busy || photos.length >= settings.maxPhotos;
  el('remove').disabled = busy || jobs.has(status);
  pointControls();
  renderFloorPlan(floorPlan, session.roomMap ?? priorRoom);
  el('map-item-form').hidden = !mapPicking;
  el('floor-form').hidden = mapPicking;
  el('manifest').href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(session, null, 2));
  if (mesh) {
    const {registeredPhotos, triangles} = mesh;
    const {boundaryEdges, nonManifoldEdges, windingConflicts} = calibration?.validation ?? mesh;
    const issues = boundaryEdges || nonManifoldEdges || windingConflicts;
    el('mesh-info').textContent = `${triangles.toLocaleString()} triangles · ${registeredPhotos} of ${photos.length} photos aligned.`
      + (issues ? ` Geometry warnings: ${boundaryEdges} open edges, ${nonManifoldEdges} non-manifold edges, ${windingConflicts} winding conflicts.` : '');
  }
  el('export').hidden = room || !calibration;
  el('reference-quality').textContent = calibration?.residuals
    ? `Reference fit RMS: ${calibration.residuals.rmsMm.toFixed(3)} mm; worst: ${calibration.residuals.maxAbsMm.toFixed(3)} mm. Check independent dimensions; this is not an accuracy certificate.`
    : '';
  if (calibration) {
    const format = new Intl.NumberFormat(undefined, {maximumSignificantDigits: 4});
    el('dimensions').textContent = `Calibrated bounding box: ${calibration.validation.dimensions.map(n => format.format(n)).join(' × ')} mm.`;
    el('download').href = scanPath('/model.stl');
  }
}

async function loadList() {
  settings = await request(base);
  el('empty').hidden = !!settings.scans.length;
  el('empty').textContent = 'No saved scans yet.';
  el('saved-scans').replaceChildren(...settings.scans.map(entry => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'btn';
    button.type = 'button';
    button.textContent = entry.name;
    button.addEventListener('click', () => action(async () => show(await request(`${base}/${entry.id}`))));
    row.append(button);
    return row;
  }));
  render();
}

async function show(scan) {
  clearTimeout(timer);
  const switched = session?.id !== scan.id;
  session = scan;
  if (switched) {
    history.replaceState(history.state, '', scanLink(scan.id));
    el('scan-link').hidden = true;
    displayedMesh = undefined;
    mapPicking = false;
    mapPoints = [];
    references = scan.calibration?.references ?? [];
    renderReferences();
    el('length').value = scan.scaleReference?.lengthMm ?? '';
    el('first-wall').value = scan.floorPlan?.firstWallMm ?? scan.scaleReference?.lengthMm ?? '';
    setPoints(scan.floorPlan?.corners ?? scan.calibration?.vertices ?? []);
  }
  render();
  if (jobs.has(scan.status)) {
    planPoll();
  } else if (scan.status === 'ready' && displayedMesh !== scan.id) {
    const mesh = await request(`${base}/${scan.id}/mesh`);
    if (session?.id !== scan.id) return;
    preview ??= meshPreview(el('mesh'), selectPoint);
    preview.load(mesh);
    setPoints(scan.floorPlan?.corners ?? scan.calibration?.vertices ?? []);
    el('zoom').setAttribute('aria-pressed', 'false');
    displayedMesh = scan.id;
    render();
  }
}

function planPoll() {
  const id = session.id;
  timer = setTimeout(async () => {
    if (busy) {
      planPoll();
      return;
    }
    try {
      const latest = await request(`${base}/${id}`);
      if (session?.id !== id || busy) return;
      errorMessage();
      await show(latest);
    } catch (error) {
      if (session?.id !== id) return;
      errorMessage(error.message);
      if (jobs.has(session.status)) planPoll();
    }
  }, 2200);
}

async function action(work) {
  if (busy) return;
  busy = true;
  errorMessage();
  render();
  try {
    await work();
  } catch (error) {
    errorMessage(error.message);
    el('error').scrollIntoView({block: 'nearest'});
  } finally {
    busy = false;
    uploadProgress = '';
    render();
    if (session && jobs.has(session.status)) {
      clearTimeout(timer);
      planPoll();
    }
  }
}

function referenceHelp() {
  const form = el('new-scan');
  const room = form.elements.kind.value === 'room';
  form.elements.lengthMm.min = room ? '10' : '0.1';
  el('reference-help').textContent = room
    ? 'Measure the wall between the two floor corners you will mark first. You can also enter this later.'
    : 'Measure between two landmarks you can see in the photos. You can also enter this after reconstruction.';
}

el('new-scan').elements.kind.addEventListener('change', referenceHelp);
el('new-scan').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  action(async () => {
    const length = fields.get('lengthMm');
    await show(await request(base, 'POST', {name: fields.get('name'), camera: fields.get('camera'), kind: fields.get('kind'),
      lengthMm: length ? Number(length) : null}));
    form.reset();
    referenceHelp();
    await loadList();
    el('scan-name').scrollIntoView({block: 'nearest'});
  });
});

async function jpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('This photo format cannot be opened here. Try a JPEG or take a new photo.');
    }
    const {naturalWidth: w, naturalHeight: h} = image;
    if (file.type === 'image/jpeg' && file.size <= MAX_JPEG && w * h <= 25_000_000) return file;
    const canvas = document.createElement('canvas');
    const resize = Math.min(1, 2000 / Math.max(w, h));
    canvas.width = Math.round(w * resize);
    canvas.height = Math.round(h * resize);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('The browser could not convert this photo to JPEG.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function readBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',', 2)[1]);
    reader.onerror = () => reject(new Error('The browser could not read this photo.'));
    reader.readAsDataURL(blob);
  });
}

for (const [input, source] of [['camera', 'camera-picker'], ['photos', 'image-upload']]) {
  el(input).addEventListener('change', event => {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    action(async () => {
      let failed = 0, lastError;
      for (const [index, file] of files.entries()) {
        if (session.photos.length >= settings.maxPhotos) {
          failed += files.length - index;
          lastError = new Error('The scan has reached its photo limit.');
          break;
        }
        uploadProgress = `Adding photo ${index + 1} of ${files.length}…`;
        render();
        try {
          const image = await jpeg(file);
          session = await request(scanPath('/photos'), 'POST', {
            jpeg: await readBase64(image), source, fileModifiedMs: file.lastModified || null,
          });
        } catch (error) {
          failed++;
          lastError = error;
        }
      }
      if (failed) throw new Error(`${failed} photo${failed === 1 ? '' : 's'} could not be added. ${lastError.message}`);
    });
  });
}

el('process').addEventListener('click', () => action(async () => show(await request(scanPath('/process'), 'POST', {}))));
el('remove').addEventListener('click', () => {
  if (busy || !window.confirm('Delete this scan and its photos and mesh?')) return;
  action(async () => {
    await request(scanPath(), 'DELETE', {});
    clearTimeout(timer);
    session = null;
    history.replaceState(history.state, '', scanLink());
    await loadList();
  });
});

el('copy-scan-link').addEventListener('click', async () => {
  const input = el('scan-link-url');
  const url = scanLink(session.id);
  input.value = url.href;
  el('scan-link').hidden = false;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (local) {
    el('scan-link-status').textContent = 'This address only works on this computer. Open Cubbie3D at a server address your phone can reach.';
    return;
  }
  try {
    await navigator.clipboard.writeText(input.value);
    el('scan-link-status').textContent = 'Link copied. Open it on your phone using the same Cubbie3D account.';
  } catch {
    input.focus();
    input.select();
    el('scan-link-status').textContent = 'Copy the selected link. Open it on your phone using the same Cubbie3D account.';
  }
});

for (const button of document.querySelectorAll('[data-turn]')) {
  button.addEventListener('click', () => preview?.rotate(...button.dataset.turn.split(',').map(n => Number(n) * 0.3)));
}
el('zoom').addEventListener('click', event => event.currentTarget.setAttribute('aria-pressed', String(preview?.zoom() ?? false)));
el('clear-points').addEventListener('click', () => setPoints([]));
el('add-reference').addEventListener('click', () => {
  const length = el('length').valueAsNumber;
  if (points.length !== 2 || !el('length').reportValidity() || references.length >= 12) return;
  if (references.some(ref => ref.vertices.every(i => points.includes(i)))) {
    errorMessage('Choose a different reference pair.');
    return;
  }
  references = [...references, {vertices: [...points], lengthMm: length}];
  setPoints([]);
  el('length').value = '';
  renderReferences();
});
el('reset-references').addEventListener('click', () => {
  references = [];
  renderReferences();
});
el('apply-references').addEventListener('click', () => {
  if (references.length < 3) return;
  action(async () => {
    session = await request(scanPath('/calibration'), 'PUT', {references});
  });
});
el('calibration').addEventListener('submit', event => {
  event.preventDefault();
  if (points.length !== 2) return;
  action(async () => {
    session = await request(scanPath('/calibration'), 'PUT', {vertices: points, lengthMm: el('length').valueAsNumber});
  });
});

el('undo-corner').addEventListener('click', () => setPoints(points.slice(0, -1)));
el('clear-corners').addEventListener('click', () => setPoints([]));
el('floor-form').addEventListener('submit', event => {
  event.preventDefault();
  if (points.length < 3) return;
  action(async () => {
    session = await request(scanPath('/floor-plan'), 'PUT', {
      corners: points, firstWallMm: el('first-wall').valueAsNumber,
    });
  });
});

function updateMap(body, after) {
  action(async () => {
    session = await request(scanPath('/room-map'), 'PUT', body);
    after?.();
  });
}

el('start-map-item').addEventListener('click', () => {
  mapPicking = true;
  mapPoints = [];
  el('map-item-form').reset();
  describePicks();
  markMapPoints();
  render();
  el('map-item-form').scrollIntoView({block: 'start'});
});

el('cancel-map-item').addEventListener('click', () => {
  mapPicking = false;
  mapPoints = [];
  markMapPoints();
  render();
});

el('map-item-form').elements.kind.addEventListener('change', describePicks);
el('map-item-form').addEventListener('submit', event => {
  event.preventDefault();
  const {kind, name} = event.currentTarget.elements;
  if (mapPoints.length !== 2) return;
  updateMap({operation: 'add', vertices: mapPoints, kind: kind.value,
    name: name.value.trim() || kind.selectedOptions[0].textContent}, () => {
    mapPicking = false;
    mapPoints = [];
    markMapPoints();
    requestAnimationFrame(() => el('room-map-section').scrollIntoView({block: 'start'}));
  });
});

el('room-height-form').addEventListener('submit', event => {
  event.preventDefault();
  const field = el('room-height');
  updateMap({operation: 'height', heightMm: field.value ? field.valueAsNumber : null});
});

for (const button of document.querySelectorAll('[data-room-turn]')) {
  button.addEventListener('click', () => mapPreview?.rotate(...button.dataset.roomTurn.split(',').map(n => Number(n) * 0.3)));
}

action(async () => {
  await loadList();
  const id = new URL(location.href).searchParams.get('scan');
  if (!id) return;
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('This scan link is invalid.');
  await show(await request(`${base}/${id}`));
  el('scan-name').scrollIntoView({block: 'start'});
});
