function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds === null || seconds === undefined) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const millis = Math.floor((seconds % 1) * 1000);
  return `${minutes}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function formatGap(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const sign = seconds >= 0 ? '+' : '-';
  const absolute = Math.abs(seconds);
  const minutes = Math.floor(absolute / 60);
  const secs = Math.floor(absolute % 60);
  const millis = Math.floor((absolute % 1) * 1000);
  return `${sign}${minutes}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export class UI3D {
  constructor() {
    this.el = {
      loading: document.getElementById('loading'),
      loadingStatus: document.getElementById('loading-status'),
      loadingBar: document.getElementById('loading-bar'),
      loadingPct: document.getElementById('loading-pct'),
      loadingAsset: document.getElementById('loading-asset'),
      loadingError: document.getElementById('loading-error'),
      loadingErrorText: document.getElementById('loading-error-text'),
      loadingRetry: document.getElementById('loading-retry'),
      hud: document.getElementById('hud'),
      hudLap: document.getElementById('hud-lap'),
      hudTime: document.getElementById('hud-time'),
      hudBest: document.getElementById('hud-best'),
      hudLast: document.getElementById('hud-last'),
      hudCamera: document.getElementById('hud-camera'),
      hudSpeed: document.getElementById('hud-speed'),
      hudFlags: document.getElementById('hud-flags'),
      hudVehicle: document.getElementById('hud-vehicle'),
      countdown: document.getElementById('countdown'),
      message: document.getElementById('message'),
      home: document.getElementById('home'),
      settings: document.getElementById('settings'),
      pause: document.getElementById('pause'),
      results: document.getElementById('results'),
      resultsTitle: document.getElementById('results-title'),
      resultsPlace: document.getElementById('results-place'),
      resultsSub: document.getElementById('results-sub'),
      resultsTime: document.getElementById('results-time'),
      resultsBest: document.getElementById('results-best'),
      resultsLaps: document.getElementById('results-laps'),
      resultsBody: document.getElementById('results-body'),
      catalog: document.getElementById('catalog'),
      catalogBack: document.getElementById('catalog-back'),
      catalogGrid: document.getElementById('catalog-grid'),
      catalogDetail: document.getElementById('catalog-detail'),
      error: document.getElementById('error'),
      errorText: document.getElementById('error-text'),
      errorRetry: document.getElementById('error-retry'),
      errorHome: document.getElementById('error-home'),
      touch: document.getElementById('touch'),
      soundToggle: document.getElementById('sound-toggle'),
      settingsSound: document.getElementById('settings-sound'),
      qualityButtons: Array.from(document.querySelectorAll('[data-quality]')),
      shadowButtons: Array.from(document.querySelectorAll('[data-shadow]')),
      cameraButtons: Array.from(document.querySelectorAll('[data-camera]'))
    };
    this.messageTimer = null;
    this.countdownTimer = null;
  }

  showScreen(name) {
    const screens = ['home', 'settings', 'pause', 'catalog', 'results', 'error'];
    for (const id of screens) {
      if (this.el[id]) this.el[id].classList.toggle('hidden', id !== name);
    }
  }

  hideScreens() {
    for (const id of ['home', 'settings', 'pause', 'catalog', 'results', 'error']) {
      if (this.el[id]) this.el[id].classList.add('hidden');
    }
  }

  setLoading(percent, status, asset) {
    const safe = Math.max(0, Math.min(100, Math.round(percent)));
    if (this.el.loadingBar) this.el.loadingBar.style.width = `${safe}%`;
    if (this.el.loadingPct) this.el.loadingPct.textContent = `${safe}%`;
    if (this.el.loadingStatus && status) this.el.loadingStatus.textContent = status;
    if (this.el.loadingAsset && asset) this.el.loadingAsset.textContent = asset;
    if (this.el.loading) this.el.loading.setAttribute('aria-valuenow', String(safe));
  }

  showLoadingError(message) {
    if (this.el.loadingErrorText) this.el.loadingErrorText.textContent = message;
    if (this.el.loadingError) this.el.loadingError.classList.remove('hidden');
    if (this.el.loadingStatus) this.el.loadingStatus.textContent = 'Startup failed';
  }

  hideLoading() {
    if (this.el.loading) this.el.loading.classList.add('hidden');
  }

  showHUD(visible) {
    if (this.el.hud) this.el.hud.classList.toggle('hidden', !visible);
  }

  updateHUD(data) {
    if (!data) return;
    if (this.el.hudLap) this.el.hudLap.textContent = `${data.lap}/${data.totalLaps}`;
    if (this.el.hudTime) this.el.hudTime.textContent = formatTime(data.time);
    if (this.el.hudBest) this.el.hudBest.textContent = formatTime(data.bestLap);
    if (this.el.hudLast) this.el.hudLast.textContent = formatTime(data.lastLap);
    if (this.el.hudCamera) this.el.hudCamera.textContent = data.cameraLabel || (data.camera === 'cockpit' ? 'COCKPIT' : 'CHASE');
    if (this.el.hudSpeed) {
      const value = Math.max(0, Math.round(data.speedKmh || 0));
      this.el.hudSpeed.textContent = String(value);
    }
    if (this.el.hudFlags) {
      this.el.hudFlags.textContent = data.flags || 'READY';
      this.el.hudFlags.classList.toggle('warn', Boolean(data.warn));
    }
    if (this.el.hudVehicle) this.el.hudVehicle.textContent = data.vehicle || 'PROTOTYPE GT';
  }

  showCountdown(text) {
    if (!this.el.countdown) return;
    this.el.countdown.textContent = text;
    this.el.countdown.classList.remove('hidden');
  }

  hideCountdown() {
    if (this.el.countdown) this.el.countdown.classList.add('hidden');
  }

  showMessage(text, duration = 1800) {
    if (!this.el.message) return;
    this.el.message.textContent = text;
    this.el.message.classList.remove('hidden');
    if (this.messageTimer) clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => {
      this.el.message.classList.add('hidden');
      this.messageTimer = null;
    }, duration);
  }

  showResults(data) {
    if (!this.el.results) return;
    if (this.el.resultsTitle) this.el.resultsTitle.textContent = data.title || 'Drive complete';
    if (this.el.resultsPlace) this.el.resultsPlace.textContent = data.place || '1st';
    if (this.el.resultsSub) this.el.resultsSub.textContent = data.sub || '';
    if (this.el.resultsTime) this.el.resultsTime.textContent = formatTime(data.totalTime);
    if (this.el.resultsBest) this.el.resultsBest.textContent = formatTime(data.bestLap);
    if (this.el.resultsLaps) this.el.resultsLaps.textContent = `${data.laps}/${data.totalLaps}`;
    const body = this.el.resultsBody;
    if (body) {
      body.innerHTML = '';
      for (const lap of data.laps || []) {
        const row = document.createElement('tr');
        const lapCell = document.createElement('td'); lapCell.textContent = String(lap.number);
        const timeCell = document.createElement('td'); timeCell.textContent = formatTime(lap.time);
        const gapCell = document.createElement('td'); gapCell.textContent = formatGap(lap.gap);
        row.append(lapCell, timeCell, gapCell);
        body.appendChild(row);
      }
    }
    this.showScreen('results');
  }

  renderCatalog(entries, { onSelect, onDetail }) {
    const grid = this.el.catalogGrid;
    if (!grid) return;
    grid.innerHTML = '';
    const detail = this.el.catalogDetail;
    if (detail) detail.classList.add('hidden');
    let selectedId = null;

    const makeCard = (entry) => {
      const card = document.createElement('div');
      card.className = `catalog-card ${entry.available ? '' : 'unavailable'}`;
      const badge = document.createElement('span');
      badge.className = `catalog-badge ${entry.available ? 'available' : 'unavailable'}`;
      badge.textContent = entry.available ? 'READY' : 'UNAVAILABLE';
      const title = document.createElement('div');
      title.className = 'catalog-title';
      title.textContent = `${entry.make} ${entry.model}`;
      const sub = document.createElement('div');
      sub.className = 'catalog-sub';
      sub.textContent = entry.category;
      const meta = document.createElement('div');
      meta.className = 'catalog-meta';
      meta.textContent = `${entry.year} · ${entry.id}`;
      const actions = document.createElement('div');
      actions.className = 'catalog-actions';
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'btn-select';
      select.textContent = entry.available ? 'SELECT VEHICLE' : 'NO ASSET';
      select.disabled = !entry.available;
      select.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!entry.available) return;
        selectedId = entry.id;
        if (onSelect) onSelect(entry);
        document.querySelectorAll('.catalog-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        if (detail) {
          detail.classList.remove('hidden');
          detail.innerHTML = `
            <h3>${entry.make} ${entry.model}</h3>
            <div class="meta-row"><b>Category:</b> ${entry.category}</div>
            <div class="meta-row"><b>Model year:</b> ${entry.year}</div>
            <div class="meta-row"><b>ID:</b> ${entry.id}</div>
            <div class="meta-row"><b>Status:</b> ${entry.available ? 'Verified asset ready' : 'No verified asset'}</div>
            <div class="source"><b>Asset source:</b> ${entry.assetSource || 'unsourced'}</div>
            <div class="source"><b>License:</b> ${entry.license || 'none'}</div>
            <div class="source"><b>Attribution:</b> ${entry.attribution || 'none'}</div>
            <div class="source"><b>Redistribution:</b> ${entry.redistribution || 'none'}</div>
          `;
        }
      });
      const inspect = document.createElement('button');
      inspect.type = 'button';
      inspect.className = 'btn-unavailable';
      inspect.textContent = 'INSPECT';
      inspect.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (onDetail) onDetail(entry);
      });
      actions.append(select, inspect);
      card.append(badge, title, sub, meta, actions);
      card.addEventListener('click', () => select.click());
      grid.appendChild(card);
    };

    for (const entry of entries) makeCard(entry);
    return selectedId;
  }

  openCatalog() {
    this.showScreen('catalog');
    if (this.el.catalogBack) this.el.catalogBack.classList.remove('hidden');
  }

  closeCatalog() {
    this.showScreen('home');
  }

  setTouch(visible) {
    if (this.el.touch) this.el.touch.classList.toggle('hidden', !visible);
  }

  setSound(enabled) {
    if (this.el.soundToggle) this.el.soundToggle.textContent = `SOUND: ${enabled ? 'ON' : 'OFF'}`;
    if (this.el.settingsSound) this.el.settingsSound.textContent = enabled ? 'ON' : 'OFF';
  }

  setQuality(value) {
    for (const button of this.el.qualityButtons) button.classList.toggle('selected', button.dataset.quality === value);
  }

  setShadows(enabled) {
    for (const button of this.el.shadowButtons) button.classList.toggle('selected', (button.dataset.shadow === 'on') === Boolean(enabled));
  }

  setCamera(value) {
    for (const button of this.el.cameraButtons) button.classList.toggle('selected', button.dataset.camera === value);
  }
}