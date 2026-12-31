const SILENT_VIDEO_DATA_URI =
  'data:video/mp4;base64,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';

const GESTURE_EVENTS = ['touchstart', 'pointerdown', 'click', 'keydown'];

export class KeepAwakeEngine {
  constructor(onChange = null) {
    this.onChange = typeof onChange === 'function' ? onChange : null;
    this.enabled = false;
    this.wakeLock = null;
    this.nativeActive = false;
    this.silentCtx = null;
    this.silentSrc = null;
    this.audioActive = false;
    this.videoEl = null;
    this.videoActive = false;
    this.watchdogTimer = null;
    this.gestureListenersAttached = false;

    this.boundVisibilityChange = () => this.onVisibilityChange();
    this.boundFocus = () => this.onFocus();
    this.boundGesture = (e) => {
      if (e && e.isTrusted === false) return;
      this.armFromGesture();
    };
  }

  getStatus() {
    const active = this.nativeActive || this.videoActive;
    let modeLabel = 'Off';
    if (this.enabled) {
      if (this.nativeActive && this.videoActive) {
        modeLabel = this.audioActive ? 'Wake Lock + NoSleep + Audio' : 'Wake Lock + NoSleep';
      } else if (this.nativeActive) {
        modeLabel = this.audioActive ? 'Wake Lock + Audio' : 'Wake Lock';
      } else if (this.videoActive) {
        modeLabel = this.audioActive ? 'NoSleep Video + Audio' : 'NoSleep Video';
      } else {
        modeLabel = 'Tap once to arm';
      }
    }
    return {
      enabled: this.enabled,
      active,
      nativeActive: this.nativeActive,
      videoActive: this.videoActive,
      audioActive: this.audioActive,
      modeLabel,
    };
  }

  emit() {
    if (this.onChange) {
      this.onChange(this.getStatus());
    }
  }

  startSilentAudio() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.silentCtx) {
        this.silentCtx = new AudioCtx();
        this.silentCtx.addEventListener('statechange', () => {
          this.audioActive = Boolean(this.silentCtx && this.silentCtx.state === 'running');
          this.emit();
        });
      }
      if (!this.silentSrc) {
        const buf = this.silentCtx.createBuffer(1, this.silentCtx.sampleRate * 2, this.silentCtx.sampleRate);
        const src = this.silentCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = this.silentCtx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(this.silentCtx.destination);
        src.start();
        this.silentSrc = src;
      }
      if (this.silentCtx.state === 'suspended') {
        void this.silentCtx.resume().catch(() => {});
      }
      this.audioActive = this.silentCtx.state === 'running';
    } catch {
      this.audioActive = false;
    }
  }

  startSilentVideo() {
    try {
      if (!this.videoEl) {
        const v = document.createElement('video');
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('aria-hidden', 'true');
        v.muted = true;
        v.defaultMuted = true;
        v.loop = true;
        v.disablePictureInPicture = true;
        v.src = SILENT_VIDEO_DATA_URI;
        v.style.cssText =
          'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1;';
        v.addEventListener('playing', () => {
          this.videoActive = true;
          this.emit();
        });
        v.addEventListener('pause', () => {
          this.videoActive = false;
          this.emit();
        });
        v.addEventListener('ended', () => {
          this.videoActive = false;
          if (this.enabled && document.visibilityState === 'visible') {
            void v.play().catch(() => {});
          }
          this.emit();
        });
        document.body.appendChild(v);
        this.videoEl = v;
      }
      if (this.videoEl.paused) {
        const playPromise = this.videoEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.videoActive = !this.videoEl.paused;
              this.emit();
            })
            .catch(() => {
              this.videoActive = false;
              this.emit();
            });
        }
      } else {
        this.videoActive = true;
      }
    } catch {
      this.videoActive = false;
    }
  }

  async requestWakeLock() {
    if (!this.enabled || !('wakeLock' in navigator) || this.wakeLock) return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (!this.enabled) {
        await sentinel.release().catch(() => {});
        return;
      }
      this.wakeLock = sentinel;
      this.nativeActive = true;
      sentinel.addEventListener('release', () => {
        if (this.wakeLock === sentinel) {
          this.wakeLock = null;
          this.nativeActive = false;
          this.emit();
        }
      });
      this.emit();
    } catch {
      this.nativeActive = false;
      this.emit();
    }
  }

  armFromGesture() {
    if (!this.enabled) return;
    // Start silent audio and inline video synchronously inside user gesture before any await
    this.startSilentAudio();
    this.startSilentVideo();
    void this.requestWakeLock();
    this.emit();
  }

  attachListeners() {
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    window.addEventListener('focus', this.boundFocus);
    if (!this.gestureListenersAttached) {
      for (const ev of GESTURE_EVENTS) {
        window.addEventListener(ev, this.boundGesture, { passive: true, capture: true });
      }
      this.gestureListenersAttached = true;
    }
    if (!this.watchdogTimer) {
      this.watchdogTimer = window.setInterval(() => {
        if (!this.enabled || document.visibilityState !== 'visible') return;
        if (!this.wakeLock) void this.requestWakeLock();
        if (this.videoEl && this.videoEl.paused) {
          void this.videoEl.play().catch(() => {});
        }
        if (this.silentCtx && this.silentCtx.state === 'suspended') {
          void this.silentCtx.resume().catch(() => {});
        }
      }, 15000);
    }
  }

  detachListeners() {
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    window.removeEventListener('focus', this.boundFocus);
    if (this.gestureListenersAttached) {
      for (const ev of GESTURE_EVENTS) {
        window.removeEventListener(ev, this.boundGesture, { capture: true });
      }
      this.gestureListenersAttached = false;
    }
    if (this.watchdogTimer) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  onVisibilityChange() {
    if (document.visibilityState === 'visible' && this.enabled) {
      void this.requestWakeLock();
      if (this.silentCtx && this.silentCtx.state === 'suspended') {
        void this.silentCtx.resume().catch(() => {});
      }
      if (this.videoEl && this.videoEl.paused) {
        void this.videoEl.play().catch(() => {});
      }
    }
  }

  onFocus() {
    if (!this.enabled) return;
    if (!this.wakeLock) void this.requestWakeLock();
    if (this.videoEl && this.videoEl.paused) {
      void this.videoEl.play().catch(() => {});
    }
  }

  enable(fromGesture = false) {
    this.enabled = true;
    this.attachListeners();
    if (fromGesture) {
      this.armFromGesture();
    } else {
      // Best-effort initial attempt (works immediately on many desktop/Android browsers;
      // mobile Safari/strict browsers auto-arm on the very first tap/gesture)
      this.startSilentVideo();
      void this.requestWakeLock();
      this.emit();
    }
  }

  async disable() {
    this.enabled = false;
    this.detachListeners();

    if (this.wakeLock) {
      const sentinel = this.wakeLock;
      this.wakeLock = null;
      this.nativeActive = false;
      try {
        await sentinel.release();
      } catch {
        // ignore
      }
    } else {
      this.nativeActive = false;
    }

    if (this.silentSrc) {
      try {
        this.silentSrc.stop();
      } catch {
        // ignore
      }
      this.silentSrc = null;
    }
    if (this.silentCtx) {
      const ctx = this.silentCtx;
      this.silentCtx = null;
      this.audioActive = false;
      try {
        await ctx.close();
      } catch {
        // ignore
      }
    } else {
      this.audioActive = false;
    }

    if (this.videoEl) {
      try {
        this.videoEl.pause();
        this.videoEl.remove();
      } catch {
        // ignore
      }
      this.videoEl = null;
    }
    this.videoActive = false;
    this.emit();
  }
}
