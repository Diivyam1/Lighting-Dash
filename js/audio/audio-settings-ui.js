/* Lighting Dash — Phase 6 audio settings panel and browser autoplay handling. */
(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const SLIDERS = [
    ['master', 'audio-master', 'Master'],
    ['engine', 'audio-engine', 'Engine'],
    ['tyre', 'audio-tyre', 'Tyre'],
    ['environment', 'audio-environment', 'Environment'],
    ['sfx', 'audio-sfx', 'Effects'],
    ['music', 'audio-music', 'Music']
  ];

  function audio() { return LD.getAudio(); }

  function sync() {
    const a = audio();
    const s = a.getSettings();
    SLIDERS.forEach(function (pair) {
      const el = $(pair[1]);
      if (el) {
        el.value = Math.round(s[pair[0]] * 100);
        const out = document.querySelector('[data-audio-val="' + pair[0] + '"]');
        if (out) out.textContent = Math.round(s[pair[0]] * 100) + '%';
      }
    });
    const mute = $('audio-mute');
    if (mute) mute.checked = !!s.muted;
    const music = $('audio-music-enable');
    if (music) music.checked = !!s.musicEnabled;
    const profile = $('audio-profile-label');
    if (profile) {
      const d = a.profileId ? a.getProfile() : null;
      const vid = a.vehicleId || '—';
      profile.textContent = 'Active profile: ' + (d ? d.profile.label : 'none') + ' · vehicle: ' + vid + ' · designed synthesis approximation (no licensed recordings).';
    }
    const soundBtn = $('sound-toggle');
    if (soundBtn) soundBtn.textContent = 'SOUND: ' + (s.muted ? 'OFF' : 'ON');
  }

  function openPanel() {
    const el = $('audio-settings');
    if (el) el.classList.remove('hidden');
    audio().unlock();
    sync();
  }

  function closePanel() {
    const el = $('audio-settings');
    if (el) el.classList.add('hidden');
  }

  function wire() {
    const a = audio();
    if (!a) return;

    SLIDERS.forEach(function (pair) {
      const el = $(pair[1]);
      if (!el) return;
      el.addEventListener('input', function () {
        a.unlock();
        a.setVolume(pair[0], Number(el.value) / 100);
        const out = document.querySelector('[data-audio-val="' + pair[0] + '"]');
        if (out) out.textContent = el.value + '%';
      });
    });
    const mute = $('audio-mute');
    if (mute) mute.addEventListener('change', function () { a.unlock(); a.setMuted(mute.checked); sync(); });
    const music = $('audio-music-enable');
    if (music) music.addEventListener('change', function () { a.unlock(); a.setMusicEnabled(music.checked); sync(); });

    ['home-audio-btn', 'sim-audio-btn', 'garage-audio-btn'].forEach(function (id) {
      const b = $(id);
      if (b) b.addEventListener('click', function (e) { e.preventDefault(); openPanel(); });
    });
    const close = $('audio-close-btn');
    if (close) close.addEventListener('click', closePanel);
    const reset = $('audio-reset-btn');
    if (reset) reset.addEventListener('click', function () { a.resetSettings(); a.applyVolumes(); sync(); });

    /* Proper autoplay unlock: first real gesture anywhere unlocks the context. */
    const unlockOnce = function () {
      a.unlock();
      window.removeEventListener('pointerdown', unlockOnce, true);
      window.removeEventListener('keydown', unlockOnce, true);
    };
    window.addEventListener('pointerdown', unlockOnce, true);
    window.addEventListener('keydown', unlockOnce, true);
    window.addEventListener('DOMContentLoaded', sync);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  LD.AudioSettingsUI = { open: openPanel, close: closePanel, sync: sync };
})();
