import { createApp, reactive } from '../vendor/petite-vue.es.js';
import {
  THEMES,
  FONT_PAIRINGS,
  ANIMATION_VIBES,
  EVENT_TYPES,
  getThemeById,
  getFontById,
  getVibeById,
  getEventTypeById,
} from './themes.js';
import {
  FB_LIVE_DEFAULT_DELAY_SEC,
  FB_LIVE_PRESETS,
  getLocalTimeZone,
  getSupportedTimeZones,
  getDefaultNewYearTarget,
  getTonightMidnightTarget,
  getOffsetMinutesTarget,
  formatDurationParts,
  formatTimeExplicit,
  analyzeTargetGuardrails,
  syncNetworkTime,
} from './time-engine.js';
import {
  saveAssetImage,
  getAssetRecord,
  deleteAsset,
  loadState,
  saveState,
  loadSavedEvents,
  saveSavedEvents,
  exportBundle,
  importBundle,
} from './storage.js';
import {
  ASPECT_PRESETS,
  ART_STYLES,
  ATTACH_ROLES,
  detectDeviceAspectRatio,
  resolveAspectInfo,
  buildAiImagePrompt,
} from './prompt-generator.js';
import { CelebrationCanvas } from './celebration.js';
import { SoundEngine } from './audio.js';
import { KeepAwakeEngine } from './keep-awake.js';

// Non-reactive singleton controllers (never wrap in petite-vue reactive proxy)
let celebrationCtrl = null;
const soundEngine = new SoundEngine();
let keepAwakeEngine = null;
let deferredInstallPrompt = null;
let hudTimer = null;
let toastTimer = null;
let flashTimer = null;
let tickInterval = null;
let lastTickSecond = null;
let hasCelebratedReal = false;
let hasCelebratedRehearsal = false;
let bgBlobUrl = null;
let logoBlobUrl = null;

function migrateLegacyCelebration(cfg) {
  if (!cfg || typeof cfg !== 'object') return cfg;
  if (typeof cfg.celebrationHero === 'string' && cfg.celebrationHero.trim().length > 0) {
    return cfg;
  }
  const legacy = typeof cfg.celebrationText === 'string' ? cfg.celebrationText.trim() : '';
  if (!legacy) return cfg;
  const match = /^(.+?)\s+(\d{4}!*)$/.exec(legacy);
  if (match) {
    cfg.celebrationKicker = match[1].replace(/[!,.\s]+$/, '');
    cfg.celebrationHero = match[2].replace(/!+$/, '');
  } else {
    cfg.celebrationKicker = '';
    cfg.celebrationHero = legacy;
  }
  return cfg;
}

function createDefaultConfig() {
  const localTz = getLocalTimeZone();
  const defNy = getDefaultNewYearTarget(Date.now(), localTz);
  const theme = THEMES[0];
  return {
    eventType: defNy.eventType || 'new-year',
    eventName: defNy.eventName,
    subtitle: defNy.subtitle,
    celebrationKicker: defNy.celebrationKicker || 'Happy New Year',
    celebrationHero: defNy.celebrationHero || String(new Date().getFullYear() + 1),
    celebrationText: defNy.celebrationText,
    animationVibe: 'super-flash-boomerang',
    targetDate: defNy.dateStr,
    targetTime: defNy.timeStr,
    timeZone: localTz,
    deliveryMode: 'in-person',
    streamDelaySec: 0,
    cleanBroadcast: false,
    useNetworkTime: true,
    keepAwake: true,
    themeId: theme.id,
    fontId: theme.fontId,
    textColor: theme.textColor,
    accentColor: theme.accentColor,
    bgImageUrl: '',
    bgFit: 'cover',
    bgPosition: 'center center',
    bgBlur: 0,
    bgDim: theme.bgDim,
    logoSize: 96,
    layoutAlign: 'center',
    toolbarPosition: 'bottom',
    tvOverscanSafe: false,
    extraBottomMargin: 0,
    autoHideZeroUnits: true,
    showMillis: false,
    showTargetPill: true,
    showLiveClock: false,
    showCountUpAfterZero: false,
  };
}

function createDefaultPromptConfig() {
  return {
    aspectPreset: 'auto',
    specifics: '',
    styleId: 'cinematic-fireworks',
    attachEnabled: false,
    attachCount: '1',
    attachRoles: ['portrait'],
    attachNotes: '',
    noTextInImage: true,
    midjourneyFlags: false,
  };
}

const persisted = loadState();
const initialConfig = migrateLegacyCelebration({
  ...createDefaultConfig(),
  ...(persisted && persisted.config ? persisted.config : {}),
});
const initialPromptConfig = {
  ...createDefaultPromptConfig(),
  ...(persisted && persisted.promptConfig ? persisted.promptConfig : {}),
};

const state = reactive({
  config: initialConfig,
  promptConfig: initialPromptConfig,
  savedEvents: loadSavedEvents(),
  newPresetName: '',
  exportIncludeImages: true,

  // Static catalogs
  themes: THEMES,
  fonts: FONT_PAIRINGS,
  eventTypes: EVENT_TYPES,
  animationVibes: ANIMATION_VIBES,
  timeZones: getSupportedTimeZones(),
  fbPresets: FB_LIVE_PRESETS,
  aspectPresets: ASPECT_PRESETS,
  artStyles: ART_STYLES,
  attachRoles: ATTACH_ROLES,

  // UI state
  settingsOpen: false,
  activeTab: 'time',
  standbyActive: false,
  rehearsalActive: false,
  rehearsalEndUtcMs: 0,
  hudHidden: false,
  presenterLocked: false,
  isFullscreen: false,
  soundEnabled: false,
  wakeLockActive: false,
  keepAwakeState: {
    enabled: true,
    active: false,
    nativeActive: false,
    videoActive: false,
    audioActive: false,
    modeLabel: 'Arming...',
  },
  toastMessage: '',
  bgObjectUrl: '',
  bgUrlError: false,
  logoSrc: '',
  promptCopied: false,
  deviceAspect: detectDeviceAspectRatio(),
  canInstallPwa: false,
  swReady: false,
  updateAvailable: false,

  // Drift state
  driftState: {
    loading: false,
    checked: false,
    ok: false,
    driftMs: 0,
    statusText: 'Not checked yet',
  },

  // Live clock display state (updated only when formatted strings change)
  display: {
    dd: '00',
    hh: '00',
    mm: '00',
    ss: '00',
    ms2: '00',
    showDays: true,
    showHours: true,
    showMinutes: true,
    isFinal15: false,
    isFinal10: false,
    isFinal9: false,
    soloDigit: '9',
    tickParity: 0,
    flashBurstActive: false,
    isZeroReached: false,
    elapsedText: '00:00:00',
    liveNowText: '',
  },

  // Guardrails snapshot (refreshed on config change & every 15s)
  guardrails: {
    valid: true,
    realTargetUtcMs: NaN,
    effectiveTargetUtcMs: NaN,
    remainingMs: 0,
    effectiveRemainingMs: 0,
    alerts: [],
    summaryText: '',
    targetDateLabel: '',
    target12hLabel: '',
    target24hLabel: '',
    tzOffsetLabel: '',
    tzComparison: null,
    dualStreamPreview: null,
  },

  get activeTheme() {
    return getThemeById(this.config.themeId);
  },

  get activeFont() {
    return getFontById(this.config.fontId);
  },

  get activeVibe() {
    return getVibeById(this.config.animationVibe);
  },

  get isHeroLong() {
    return (this.config.celebrationHero || '').trim().length > 8;
  },

  get effectiveBgSrc() {
    if (this.bgObjectUrl) return this.bgObjectUrl;
    if (this.config.bgImageUrl && !this.bgUrlError) return this.config.bgImageUrl.trim();
    return '';
  },

  get isCleanBroadcast() {
    return Boolean(this.config.deliveryMode === 'facebook-live' && this.config.cleanBroadcast);
  },

  get criticalAlert() {
    const danger = this.guardrails.alerts.find((a) => a.severity === 'danger');
    if (danger) return danger;
    return this.guardrails.alerts.find((a) => a.severity === 'warning' && a.id !== 'STREAM_OFFSET_ACTIVE') || null;
  },

  get stageStyleVars() {
    const theme = this.activeTheme;
    const font = this.activeFont;
    return {
      '--bg-gradient': theme.bgGradient,
      '--text-color': this.config.textColor || theme.textColor,
      '--muted-color': theme.mutedColor,
      '--accent-color': this.config.accentColor || theme.accentColor,
      '--accent-secondary': theme.accentSecondary,
      '--card-bg': theme.cardBg,
      '--card-border': theme.cardBorder,
      '--font-display': font.display,
      '--font-body': font.body,
      '--font-digits': font.digits,
      '--bg-blur': `${this.config.bgBlur}px`,
      '--bg-dim': String(this.config.bgDim),
      '--scrim-rgb': theme.scrimColor || '0, 0, 0',
      '--bg-fit': this.config.bgFit || 'cover',
      '--bg-pos': this.config.bgPosition || 'center center',
      '--logo-size': `${this.config.logoSize || 96}px`,
      '--glow-strength': String(theme.glowStrength),
      '--extra-bottom-margin': `${this.config.extraBottomMargin || 0}px`,
    };
  },

  get resolvedPromptAspect() {
    return resolveAspectInfo(this.promptConfig.aspectPreset, this.deviceAspect).ratio;
  },

  get generatedPrompt() {
    return buildAiImagePrompt({
      eventName: this.config.eventName,
      theme: this.activeTheme,
      textColor: this.config.textColor,
      accentColor: this.config.accentColor,
      promptConfig: this.promptConfig,
      deviceAspect: this.deviceAspect,
    });
  },

  get pwaInstallHint() {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) return 'EveDrop is running in standalone fullscreen PWA mode.';
    if (isIos) return 'On iPhone/iPad Safari, tap Share → "Add to Home Screen" for true edge-to-edge fullscreen and offline access.';
    if (this.canInstallPwa) return 'Install EveDrop as a standalone fullscreen app with offline support.';
    return 'Use your browser menu ("Install App" / "Add to Home Screen") for standalone fullscreen and offline playback.';
  },

  getNowUtcMs() {
    const drift = this.config.useNetworkTime && this.driftState.ok ? this.driftState.driftMs : 0;
    return Date.now() + drift;
  },

  persist() {
    saveState({
      config: { ...this.config },
      promptConfig: {
        ...this.promptConfig,
        attachRoles: [...this.promptConfig.attachRoles],
      },
    });
  },

  showToast(msg, duration = 2600) {
    this.toastMessage = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      this.toastMessage = '';
    }, duration);
  },

  recomputeGuardrails() {
    this.guardrails = analyzeTargetGuardrails({
      dateStr: this.config.targetDate,
      timeStr: this.config.targetTime,
      timeZone: this.config.timeZone,
      eventName: this.config.eventName,
      eventType: this.config.eventType || 'new-year',
      deliveryMode: this.config.deliveryMode,
      streamDelaySec: this.config.streamDelaySec,
      nowUtcMs: this.getNowUtcMs(),
      clockDriftMs: this.driftState.driftMs,
      useNetworkTime: this.config.useNetworkTime,
      driftChecked: this.driftState.checked,
    });
  },

  updateTick() {
    const nowMs = this.getNowUtcMs();
    const targetMs = this.rehearsalActive
      ? this.rehearsalEndUtcMs
      : this.guardrails.effectiveTargetUtcMs;

    if (!Number.isFinite(targetMs)) return;

    const remainingMs = targetMs - nowMs;

    if (this.config.showLiveClock) {
      const liveText = formatTimeExplicit(nowMs, this.config.timeZone, true).time12;
      if (this.display.liveNowText !== liveText) this.display.liveNowText = liveText;
    }

    if (remainingMs <= 0) {
      if (!this.display.isZeroReached) {
        this.display.isZeroReached = true;
        this.display.isFinal15 = false;
        this.display.isFinal10 = false;
        this.display.isFinal9 = false;
        this.display.dd = '00';
        this.display.hh = '00';
        this.display.mm = '00';
        this.display.ss = '00';
        this.display.ms2 = '00';
        const alreadyCelebrated = this.rehearsalActive ? hasCelebratedRehearsal : hasCelebratedReal;
        if (!alreadyCelebrated && !this.standbyActive) {
          if (this.rehearsalActive) hasCelebratedRehearsal = true;
          else hasCelebratedReal = true;
          this.triggerCelebration();
        }
      }
      const elapsed = formatDurationParts(Math.abs(remainingMs));
      const elapsedStr = elapsed.days > 0
        ? `${elapsed.days}d ${elapsed.hh}:${elapsed.mm}:${elapsed.ss}`
        : `${elapsed.hh}:${elapsed.mm}:${elapsed.ss}`;
      if (this.display.elapsedText !== elapsedStr) {
        this.display.elapsedText = elapsedStr;
      }
      return;
    }

    // Still counting down
    if (this.display.isZeroReached) {
      this.display.isZeroReached = false;
      this.display.flashBurstActive = false;
      if (celebrationCtrl) celebrationCtrl.stop();
    }

    const totalSecondsCeil = Math.ceil(remainingMs / 1000);
    const isFinal15 = totalSecondsCeil <= 15 && totalSecondsCeil >= 10;
    const isFinal10 = totalSecondsCeil <= 10;
    const isFinal9 = totalSecondsCeil <= 9 && totalSecondsCeil >= 1;
    const cardMs = (this.config.showMillis && !isFinal15) ? remainingMs : totalSecondsCeil * 1000;
    const parts = formatDurationParts(cardMs);
    const soloDigit = String(Math.min(9, Math.max(1, totalSecondsCeil)));
    const tickParity = totalSecondsCeil % 2;

    if (this.display.dd !== parts.dd) this.display.dd = parts.dd;
    if (this.display.hh !== parts.hh) this.display.hh = parts.hh;
    if (this.display.mm !== parts.mm) this.display.mm = parts.mm;
    if (this.display.ss !== parts.ss) this.display.ss = parts.ss;
    if (this.config.showMillis && this.display.ms2 !== parts.ms2) this.display.ms2 = parts.ms2;

    const hide = this.config.autoHideZeroUnits;
    const showDays = !hide || parts.days > 0;
    const showHours = !hide || parts.days > 0 || parts.hours > 0;
    const showMinutes = !hide || parts.days > 0 || parts.hours > 0 || parts.minutes > 0;

    if (this.display.showDays !== showDays) this.display.showDays = showDays;
    if (this.display.showHours !== showHours) this.display.showHours = showHours;
    if (this.display.showMinutes !== showMinutes) this.display.showMinutes = showMinutes;
    if (this.display.isFinal15 !== isFinal15) this.display.isFinal15 = isFinal15;
    if (this.display.isFinal10 !== isFinal10) this.display.isFinal10 = isFinal10;
    if (this.display.isFinal9 !== isFinal9) this.display.isFinal9 = isFinal9;
    if (this.display.soloDigit !== soloDigit) this.display.soloDigit = soloDigit;
    if (this.display.tickParity !== tickParity) this.display.tickParity = tickParity;

    // Audio ticks during final 10 seconds
    if (isFinal10 && totalSecondsCeil !== lastTickSecond) {
      lastTickSecond = totalSecondsCeil;
      if (this.soundEnabled && !this.standbyActive) {
        soundEngine.playTick(totalSecondsCeil);
      }
    } else if (!isFinal10) {
      lastTickSecond = null;
    }
  },

  triggerCelebration() {
    const vibe = this.activeVibe;
    if (vibe.flashBloom) {
      this.display.flashBurstActive = false;
      if (flashTimer) clearTimeout(flashTimer);
      requestAnimationFrame(() => {
        this.display.flashBurstActive = true;
        flashTimer = setTimeout(() => {
          this.display.flashBurstActive = false;
        }, 760);
      });
    }
    if (celebrationCtrl) {
      celebrationCtrl.setPalette(this.activeTheme.confettiPalette);
      celebrationCtrl.start(true, vibe.canvasMode || 'fireworks');
    }
    if (this.soundEnabled) {
      soundEngine.playCelebration();
    }
  },

  async init() {
    const canvas = document.getElementById('celebration-canvas');
    celebrationCtrl = new CelebrationCanvas(canvas);
    celebrationCtrl.setPalette(this.activeTheme.confettiPalette);

    // Compute guardrails & start ticking immediately so users never see 00:00:00 flash
    this.recomputeGuardrails();
    if (this.guardrails.effectiveRemainingMs <= 0) {
      hasCelebratedReal = true;
    }
    this.updateTick();
    this.restartTickLoop();

    // Load local images from IndexedDB asynchronously in the background
    this.restoreIndexedDbAssets();

    // Auto-refresh guardrails periodically so date-rollover / relative text stay fresh
    setInterval(() => {
      if (!this.rehearsalActive) {
        this.recomputeGuardrails();
      }
    }, 15000);

    // Wake HUD initially, then auto-hide after 4s
    this.wakeHud();

    // Listen to fullscreen & resize/orientation events
    document.addEventListener('fullscreenchange', () => {
      this.isFullscreen = Boolean(document.fullscreenElement);
    });
    window.addEventListener('resize', () => {
      this.deviceAspect = detectDeviceAspectRatio();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        this.deviceAspect = detectDeviceAspectRatio();
      }, 200);
    });

    // Refresh tick when returning to tab
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.updateTick();
      }
    });

    // Initialize 3-layer keep-awake engine (Wake Lock + NoSleep silent video + silent audio)
    keepAwakeEngine = new KeepAwakeEngine((st) => {
      this.keepAwakeState.enabled = st.enabled;
      this.keepAwakeState.active = st.active;
      this.keepAwakeState.nativeActive = st.nativeActive;
      this.keepAwakeState.videoActive = st.videoActive;
      this.keepAwakeState.audioActive = st.audioActive;
      this.keepAwakeState.modeLabel = st.modeLabel;
      this.wakeLockActive = st.active;
    });
    if (this.config.keepAwake) {
      keepAwakeEngine.enable(false);
    }

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => this.onKeyDown(e));

    // PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      this.canInstallPwa = true;
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      this.canInstallPwa = false;
      this.showToast('EveDrop installed!');
    });

    // Register Service Worker & listen for live updates
    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) {
          this.updateAvailable = true;
        }
      });
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => {
          this.swReady = true;
          if (reg.waiting && hadController) {
            this.updateAvailable = true;
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && hadController) {
                this.updateAvailable = true;
              }
            });
          });
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
          setInterval(() => reg.update().catch(() => {}), 5 * 60 * 1000);
        })
        .catch(() => {
          this.swReady = false;
        });
    }
  },

  restartTickLoop() {
    if (tickInterval) clearInterval(tickInterval);
    const ms = this.config.showMillis ? 40 : 120;
    tickInterval = setInterval(() => this.updateTick(), ms);
  },

  async restoreIndexedDbAssets() {
    const bgRec = await getAssetRecord('background');
    if (bgRec && bgRec.blob) {
      if (bgBlobUrl) URL.revokeObjectURL(bgBlobUrl);
      bgBlobUrl = URL.createObjectURL(bgRec.blob);
      this.bgObjectUrl = bgBlobUrl;
    }
    const logoRec = await getAssetRecord('logo');
    if (logoRec && logoRec.blob) {
      if (logoBlobUrl) URL.revokeObjectURL(logoBlobUrl);
      logoBlobUrl = URL.createObjectURL(logoRec.blob);
      this.logoSrc = logoBlobUrl;
    }
  },

  // ---------- HUD & Interaction ----------
  wakeHud() {
    this.hudHidden = false;
    if (hudTimer) clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      if (!this.settingsOpen && !this.standbyActive) {
        this.hudHidden = true;
      }
    }, 3800);
  },

  onStageClick(e) {
    if (this.presenterLocked || this.settingsOpen) return;
    if (e.target && e.target.closest('button, a, dialog, nav')) return;
    this.wakeHud();
  },

  openSettings(tab) {
    if (tab) this.activeTab = tab;
    if (this.activeTab === 'prompt') {
      this.deviceAspect = detectDeviceAspectRatio();
    }
    this.recomputeGuardrails();
    this.settingsOpen = true;
    const dlg = document.getElementById('settings-dialog');
    if (dlg && !dlg.open) {
      try {
        dlg.showModal();
      } catch {
        dlg.setAttribute('open', '');
      }
    }
  },

  applyAppUpdate() {
    window.location.reload();
  },

  openPromptTab() {
    this.deviceAspect = detectDeviceAspectRatio();
    this.activeTab = 'prompt';
    if (!this.settingsOpen) this.openSettings('prompt');
  },

  closeSettings() {
    const dlg = document.getElementById('settings-dialog');
    if (dlg && dlg.open) dlg.close();
    this.settingsOpen = false;
    this.wakeHud();
  },

  onDialogBackdropClick(e) {
    const dlg = document.getElementById('settings-dialog');
    if (e.target === dlg) {
      this.closeSettings();
    }
  },

  lockPresenter() {
    this.presenterLocked = true;
    this.closeSettings();
    this.showToast('Stage locked — tap Unlock to edit');
  },

  unlockPresenter() {
    this.presenterLocked = false;
    this.wakeHud();
  },

  onKeyDown(e) {
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';
    const inputType = tag === 'input' && e.target.type ? e.target.type.toLowerCase() : '';
    const isRange = inputType === 'range';

    // Escape exits rehearsal when settings drawer is closed
    if (e.key === 'Escape' && !this.settingsOpen && this.rehearsalActive) {
      e.preventDefault();
      this.exitRehearsal();
      return;
    }

    // TV Remote / D-Pad ArrowLeft & ArrowRight navigation
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      if (this.settingsOpen) {
        const isTabFocused = Boolean(e.target && e.target.closest && e.target.closest('.drawer-tabs'));
        if (isTabFocused || (!isInput && !isRange)) {
          e.preventDefault();
          const order = ['time', 'style', 'prompt', 'saved'];
          const idx = order.indexOf(this.activeTab);
          const nextTab = order[(idx + dir + order.length) % order.length];
          if (nextTab === 'prompt') this.openPromptTab();
          else this.activeTab = nextTab;
          setTimeout(() => {
            const tabBtns = document.querySelectorAll('.drawer-tabs .tab-btn');
            const targetBtn = tabBtns[order.indexOf(nextTab)];
            if (targetBtn) targetBtn.focus();
          }, 0);
          return;
        }
      } else if (!this.presenterLocked && !this.standbyActive && !isInput) {
        e.preventDefault();
        this.wakeHud();
        const btns = Array.from(document.querySelectorAll('.hud-toolbar .hud-btn'));
        if (btns.length > 0) {
          const curIdx = btns.indexOf(document.activeElement);
          const nextIdx = curIdx === -1
            ? (dir === 1 ? 0 : btns.length - 1)
            : (curIdx + dir + btns.length) % btns.length;
          btns[nextIdx].focus();
        }
        return;
      }
    }

    // Wake HUD on D-pad / Enter navigation while hidden
    if (
      !this.settingsOpen &&
      !this.presenterLocked &&
      !isInput &&
      (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter') &&
      this.hudHidden
    ) {
      this.wakeHud();
    }

    if (isInput) return;
    const k = e.key.toLowerCase();
    if (k === 's') {
      e.preventDefault();
      if (this.settingsOpen) this.closeSettings();
      else this.openSettings();
    } else if (k === 'f') {
      e.preventDefault();
      this.toggleFullscreen();
    } else if (k === 'm') {
      e.preventDefault();
      this.toggleSound();
    } else if (k === 'l') {
      e.preventDefault();
      if (this.presenterLocked) this.unlockPresenter();
      else this.lockPresenter();
    } else if (k === 't') {
      e.preventDefault();
      if (this.rehearsalActive) this.exitRehearsal();
      else this.startRehearsal(15);
    } else if (e.code === 'Space' && this.standbyActive) {
      e.preventDefault();
      this.revealFromStandby();
    }
  },

  // ---------- Standby & Rehearsal ----------
  toggleStandby() {
    this.standbyActive = !this.standbyActive;
    if (this.standbyActive && celebrationCtrl) {
      celebrationCtrl.stop();
    } else {
      this.updateTick();
    }
  },

  revealFromStandby() {
    this.standbyActive = false;
    if (this.config.keepAwake && keepAwakeEngine) {
      keepAwakeEngine.armFromGesture();
    }
    if (this.soundEnabled) {
      soundEngine.setEnabled(true);
    }
    this.updateTick();
    this.wakeHud();
  },

  startRehearsal(seconds = 15) {
    this.standbyActive = false;
    if (this.config.keepAwake && keepAwakeEngine) {
      keepAwakeEngine.armFromGesture();
    }
    this.rehearsalActive = true;
    hasCelebratedRehearsal = false;
    lastTickSecond = null;
    this.display.isZeroReached = false;
    this.display.flashBurstActive = false;
    if (celebrationCtrl) celebrationCtrl.stop();
    this.rehearsalEndUtcMs = this.getNowUtcMs() + seconds * 1000;
    this.updateTick();
    this.showToast(`Rehearsal mode: testing last ${seconds}s`);
  },

  exitRehearsal() {
    this.rehearsalActive = false;
    this.rehearsalEndUtcMs = 0;
    lastTickSecond = null;
    this.display.flashBurstActive = false;
    this.display.isFinal15 = false;
    this.display.isFinal9 = false;
    if (celebrationCtrl) celebrationCtrl.stop();
    this.recomputeGuardrails();
    this.display.isZeroReached = this.guardrails.effectiveRemainingMs <= 0;
    if (this.display.isZeroReached) hasCelebratedReal = true;
    this.updateTick();
    this.showToast('Exited rehearsal — back to real target');
  },

  applyEventType(typeId) {
    const preset = getEventTypeById(typeId);
    this.config.eventType = preset.id;
    if (preset.id === 'new-year') {
      const ny = getDefaultNewYearTarget(this.getNowUtcMs(), this.config.timeZone);
      this.config.eventName = ny.eventName;
      this.config.subtitle = ny.subtitle;
      this.config.celebrationKicker = ny.celebrationKicker;
      this.config.celebrationHero = ny.celebrationHero;
      this.config.celebrationText = ny.celebrationText;
      this.config.animationVibe = preset.vibeId;
    } else if (preset.copy) {
      this.config.eventName = preset.copy.eventName;
      this.config.subtitle = preset.copy.subtitle;
      this.config.celebrationKicker = preset.copy.celebrationKicker;
      this.config.celebrationHero = preset.copy.celebrationHero;
      this.config.celebrationText = `${preset.copy.celebrationKicker} ${preset.copy.celebrationHero}`.trim();
      if (preset.vibeId) this.config.animationVibe = preset.vibeId;
    }
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
    this.showToast(`Applied ${preset.label} preset`);
  },

  // ---------- Config Updates ----------
  updateField(key, value) {
    this.config[key] = value;
    if (key === 'bgImageUrl') this.bgUrlError = false;
    if (key === 'targetDate' || key === 'targetTime' || key === 'timeZone') {
      hasCelebratedReal = false;
      if (celebrationCtrl && !this.rehearsalActive) celebrationCtrl.stop();
    }
    this.recomputeGuardrails();
    if (key === 'showMillis') this.restartTickLoop();
    this.updateTick();
    this.persist();
  },

  updateNumeric(key, rawValue) {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    this.config[key] = num;
    this.persist();
  },

  normalizeTimeInput(val) {
    if (!val) return '00:00:00';
    return val.length === 5 ? `${val}:00` : val;
  },

  useLocalTimeZone() {
    this.updateField('timeZone', getLocalTimeZone());
    this.showToast(`Timezone set to ${this.config.timeZone}`);
  },

  applyQuickTarget(preset) {
    const now = this.getNowUtcMs();
    const tz = this.config.timeZone;
    if (preset === 'new-year') {
      const ny = getDefaultNewYearTarget(now, tz);
      this.config.eventType = 'new-year';
      this.config.targetDate = ny.dateStr;
      this.config.targetTime = ny.timeStr;
      this.config.eventName = ny.eventName;
      this.config.subtitle = ny.subtitle;
      this.config.celebrationKicker = ny.celebrationKicker;
      this.config.celebrationHero = ny.celebrationHero;
      this.config.celebrationText = ny.celebrationText;
    } else if (preset === 'tonight-mn') {
      const mn = getTonightMidnightTarget(now, tz);
      this.config.targetDate = mn.dateStr;
      this.config.targetTime = mn.timeStr;
    } else if (preset === 'plus-5m') {
      const t = getOffsetMinutesTarget(now, tz, 5);
      this.config.targetDate = t.dateStr;
      this.config.targetTime = t.timeStr;
    } else if (preset === 'plus-1h') {
      const t = getOffsetMinutesTarget(now, tz, 60);
      this.config.targetDate = t.dateStr;
      this.config.targetTime = t.timeStr;
    }
    hasCelebratedReal = false;
    if (celebrationCtrl && !this.rehearsalActive) celebrationCtrl.stop();
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
  },

  applyGuardrailFix(action) {
    const now = this.getNowUtcMs();
    const tz = this.config.timeZone;
    if (action === 'FIX_TOMORROW_MIDNIGHT' || action === 'FIX_JUMP_TONIGHT_MIDNIGHT') {
      const mn = getTonightMidnightTarget(now, tz);
      this.config.targetDate = mn.dateStr;
      this.config.targetTime = '00:00:00';
      this.showToast(`Updated to ${mn.dateStr} at 12:00 AM (Midnight)`);
    } else if (action === 'FIX_NOON_TO_MIDNIGHT') {
      this.config.targetTime = '00:00:00';
      this.showToast('Switched from Noon (12:00) to Midnight (00:00)');
    } else if (action === 'FIX_NEW_YEAR') {
      this.applyQuickTarget('new-year');
      return;
    } else if (action === 'FIX_USE_LOCAL_TZ') {
      this.useLocalTimeZone();
      return;
    } else if (action === 'FIX_IN_PERSON') {
      this.setDeliveryMode('in-person');
      return;
    } else if (action === 'FIX_ENABLE_NET_TIME') {
      this.config.useNetworkTime = true;
      this.showToast('Network time compensation enabled');
    }
    hasCelebratedReal = false;
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
  },

  // ---------- Facebook Live Delay ----------
  setDeliveryMode(mode) {
    this.config.deliveryMode = mode;
    if (mode === 'facebook-live') {
      if (!this.config.streamDelaySec || this.config.streamDelaySec === 0) {
        this.config.streamDelaySec = FB_LIVE_DEFAULT_DELAY_SEC;
      }
      this.showToast(`Facebook Live offset set to ${this.config.streamDelaySec}s early`);
    } else {
      this.config.streamDelaySec = 0;
      this.config.cleanBroadcast = false;
      this.showToast('Switched to In-Person mode (0s offset)');
    }
    hasCelebratedReal = false;
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
  },

  updateStreamDelay(raw) {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    this.config.streamDelaySec = Math.max(-120, Math.min(120, Math.round(val)));
    hasCelebratedReal = false;
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
  },

  // ---------- Network Time Sync ----------
  async runClockSync() {
    this.driftState.loading = true;
    this.driftState.statusText = 'Checking network time...';
    const result = await syncNetworkTime();
    this.driftState.loading = false;
    this.driftState.checked = true;
    if (result.ok) {
      this.driftState.ok = true;
      this.driftState.driftMs = result.driftMs;
      const absSec = (Math.abs(result.driftMs) / 1000).toFixed(2);
      const dir = Math.abs(result.driftMs) < 100 ? 'in sync' : (result.driftMs < 0 ? `${absSec}s fast` : `${absSec}s slow`);
      this.driftState.statusText = `Verified via ${result.source} (${dir}, RTT ${result.rttMs}ms)`;
      this.showToast(`Clock ${dir} (${result.source})`);
    } else {
      this.driftState.ok = false;
      this.driftState.driftMs = 0;
      this.driftState.statusText = result.error;
      this.showToast(result.error);
    }
    this.recomputeGuardrails();
    this.updateTick();
  },

  // ---------- Theme & Image Assets ----------
  applyTheme(themeId) {
    const theme = getThemeById(themeId);
    this.config.themeId = theme.id;
    this.config.fontId = theme.fontId;
    this.config.textColor = theme.textColor;
    this.config.accentColor = theme.accentColor;
    this.config.bgDim = theme.bgDim;
    if (celebrationCtrl) celebrationCtrl.setPalette(theme.confettiPalette);
    this.persist();
  },

  async onUploadBackground(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const rec = await saveAssetImage('background', file, { maxDim: 2560, preserveAlpha: false });
      if (bgBlobUrl) URL.revokeObjectURL(bgBlobUrl);
      bgBlobUrl = URL.createObjectURL(rec.blob);
      this.bgObjectUrl = bgBlobUrl;
      this.bgUrlError = false;
      this.showToast('Background saved locally for offline use!');
    } catch {
      this.showToast('Could not save background image');
    }
    e.target.value = '';
  },

  async clearBackground() {
    await deleteAsset('background');
    if (bgBlobUrl) {
      URL.revokeObjectURL(bgBlobUrl);
      bgBlobUrl = null;
    }
    this.bgObjectUrl = '';
    this.config.bgImageUrl = '';
    this.bgUrlError = false;
    this.persist();
    this.showToast('Background cleared');
  },

  onBgImageError() {
    if (!this.bgObjectUrl && this.config.bgImageUrl) {
      this.bgUrlError = true;
    }
  },

  async onUploadLogo(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const rec = await saveAssetImage('logo', file, { maxDim: 1024, preserveAlpha: true });
      if (logoBlobUrl) URL.revokeObjectURL(logoBlobUrl);
      logoBlobUrl = URL.createObjectURL(rec.blob);
      this.logoSrc = logoBlobUrl;
      this.showToast('Logo artwork saved locally!');
    } catch {
      this.showToast('Could not save logo artwork');
    }
    e.target.value = '';
  },

  async clearLogo() {
    await deleteAsset('logo');
    if (logoBlobUrl) {
      URL.revokeObjectURL(logoBlobUrl);
      logoBlobUrl = null;
    }
    this.logoSrc = '';
    this.showToast('Logo removed');
  },

  // ---------- AI Prompt Studio ----------
  updatePromptField(key, value) {
    this.promptConfig[key] = value;
    this.promptCopied = false;
    this.persist();
  },

  toggleAttachRole(roleId) {
    const list = this.promptConfig.attachRoles;
    const idx = list.indexOf(roleId);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(roleId);
    this.promptCopied = false;
    this.persist();
  },

  async copyGeneratedPrompt() {
    const text = this.generatedPrompt;
    let ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      const ta = document.getElementById('prompt-output');
      if (ta) {
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        try {
          ok = document.execCommand('copy');
        } catch {
          ok = false;
        }
      }
    }
    if (ok) {
      this.promptCopied = true;
      this.showToast('AI prompt copied! Paste it with your image attachments.');
      setTimeout(() => {
        this.promptCopied = false;
      }, 2800);
    } else {
      this.showToast('Select the prompt text and copy manually');
    }
  },

  // ---------- Audio, Wake Lock, Fullscreen ----------
  async toggleSound() {
    const next = !this.soundEnabled;
    this.soundEnabled = await soundEngine.setEnabled(next);
    if (this.soundEnabled) {
      soundEngine.playTick(10);
      this.showToast('Sound enabled (ticks + midnight chime)');
    } else {
      this.showToast('Sound muted');
    }
  },

  armKeepAwake() {
    this.config.keepAwake = true;
    this.persist();
    if (keepAwakeEngine) {
      keepAwakeEngine.enable(true);
      this.showToast('Screen Keep-Awake armed (Wake Lock + NoSleep)');
    }
  },

  async toggleWakeLock() {
    if (this.config.keepAwake) {
      this.config.keepAwake = false;
      this.persist();
      if (keepAwakeEngine) await keepAwakeEngine.disable();
      this.showToast('Screen Keep-Awake OFF');
    } else {
      this.config.keepAwake = true;
      this.persist();
      if (keepAwakeEngine) keepAwakeEngine.enable(true);
      this.showToast('Screen Keep-Awake ON (Wake Lock + NoSleep)');
    }
  },

  onToggleKeepAwakeCheckbox(checked) {
    if (checked) {
      this.config.keepAwake = true;
      this.persist();
      if (keepAwakeEngine) keepAwakeEngine.enable(true);
    } else {
      this.config.keepAwake = false;
      this.persist();
      if (keepAwakeEngine) void keepAwakeEngine.disable();
    }
  },

  async toggleFullscreen() {
    const docEl = document.documentElement;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
      return;
    }
    if (docEl.requestFullscreen) {
      try {
        await docEl.requestFullscreen();
      } catch {
        this.showToast('On iPhone, tap Share → "Add to Home Screen" for fullscreen');
      }
    } else {
      this.showToast('On iPhone, tap Share → "Add to Home Screen" for fullscreen');
    }
  },

  // ---------- Saved Presets & JSON Backup ----------
  saveCurrentPreset() {
    const name = (this.newPresetName || this.config.eventName || 'Saved Event').trim();
    const entry = {
      id: `evt-${Date.now()}`,
      name,
      savedAt: Date.now(),
      config: { ...this.config },
    };
    this.savedEvents.unshift(entry);
    saveSavedEvents(this.savedEvents);
    this.newPresetName = '';
    this.showToast(`Saved preset "${name}"`);
  },

  loadSavedPreset(item) {
    if (!item || !item.config) return;
    this.config = migrateLegacyCelebration({ ...createDefaultConfig(), ...item.config });
    hasCelebratedReal = false;
    if (celebrationCtrl) celebrationCtrl.setPalette(this.activeTheme.confettiPalette);
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
    this.showToast(`Loaded "${item.name}"`);
  },

  deleteSavedPreset(id) {
    this.savedEvents = this.savedEvents.filter((e) => e.id !== id);
    saveSavedEvents(this.savedEvents);
  },

  async onExportJson() {
    try {
      await exportBundle({ config: { ...this.config }, includeImages: this.exportIncludeImages });
      this.showToast('Exported EveDrop JSON backup');
    } catch {
      this.showToast('Export failed');
    }
  },

  async onImportJson(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importBundle(text);
      this.config = migrateLegacyCelebration({ ...createDefaultConfig(), ...result.config });
      if (result.importedBackground || result.importedLogo) {
        await this.restoreIndexedDbAssets();
      }
      hasCelebratedReal = false;
      if (celebrationCtrl) celebrationCtrl.setPalette(this.activeTheme.confettiPalette);
      this.recomputeGuardrails();
      this.updateTick();
      this.persist();
      this.showToast('Backup imported successfully!');
    } catch {
      this.showToast('Invalid EveDrop JSON backup file');
    }
    e.target.value = '';
  },

  async promptInstallPwa() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {
      // ignore
    }
    deferredInstallPrompt = null;
    this.canInstallPwa = false;
  },

  async resetAllDefaults() {
    const def = createDefaultConfig();
    this.config = def;
    this.promptConfig = createDefaultPromptConfig();
    await this.clearBackground();
    await this.clearLogo();
    hasCelebratedReal = false;
    if (celebrationCtrl) {
      celebrationCtrl.stop();
      celebrationCtrl.setPalette(this.activeTheme.confettiPalette);
    }
    this.recomputeGuardrails();
    this.updateTick();
    this.persist();
    this.showToast('Reset to Next New Year defaults');
  },
});

createApp(state).mount('#app');
