const FALLBACK_TIMEZONES = [
  'UTC',
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Bangkok',
  'Asia/Jakarta',
  'Asia/Kuala_Lumpur',
  'Asia/Taipei',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Perth',
  'Pacific/Auckland',
  'Pacific/Honolulu',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Stockholm',
  'Europe/Athens',
  'Europe/Istanbul',
  'Africa/Johannesburg',
  'Africa/Cairo',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'America/Toronto',
  'America/Vancouver',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
];

export const FB_LIVE_DEFAULT_DELAY_SEC = 15;
export const FB_LIVE_PRESETS = [
  { sec: 5, label: '5s Low-Latency' },
  { sec: 15, label: '15s FB Live Avg' },
  { sec: 20, label: '20s OBS / RTMP' },
  { sec: 30, label: '30s High-Latency' },
];

export function getLocalTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getSupportedTimeZones() {
  const localTz = getLocalTimeZone();
  let zones = [];
  if (typeof Intl.supportedValuesOf === 'function') {
    try {
      zones = Intl.supportedValuesOf('timeZone');
    } catch {
      zones = [];
    }
  }
  if (!zones || zones.length === 0) {
    zones = [...FALLBACK_TIMEZONES];
  }
  const set = new Set(zones);
  set.add(localTz);
  set.add('UTC');
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function pad2(n) {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

function getZoneFormatter(timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
}

export function getPartsInZone(utcMs, timeZone) {
  const formatter = getZoneFormatter(timeZone);
  const parts = formatter.formatToParts(new Date(utcMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  // Guard against any legacy ICU returning 24 for midnight
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

function getZoneOffsetMs(utcMs, timeZone) {
  const p = getPartsInZone(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const roundedUtc = Math.floor(utcMs / 1000) * 1000;
  return asUtc - roundedUtc;
}

export function wallClockToUtcMs(dateStr, timeStr, timeZone) {
  if (!dateStr || !timeStr) {
    return { valid: false, utcMs: NaN, dstGapAdjusted: false };
  }
  const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const tMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!dMatch || !tMatch) {
    return { valid: false, utcMs: NaN, dstGapAdjusted: false };
  }
  const year = Number(dMatch[1]);
  const month = Number(dMatch[2]);
  const day = Number(dMatch[3]);
  const hour = Number(tMatch[1]);
  const minute = Number(tMatch[2]);
  const second = Number(tMatch[3] || 0);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return { valid: false, utcMs: NaN, dstGapAdjusted: false };
  }

  // Validate calendar day (e.g. reject Feb 30)
  const checkCal = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  if (
    checkCal.getUTCFullYear() !== year ||
    checkCal.getUTCMonth() !== month - 1 ||
    checkCal.getUTCDate() !== day
  ) {
    return { valid: false, utcMs: NaN, dstGapAdjusted: false };
  }

  let tz = timeZone || getLocalTimeZone();
  try {
    getZoneFormatter(tz);
  } catch {
    tz = 'UTC';
  }

  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  // 2-pass offset refinement to handle DST transitions cleanly
  const offset1 = getZoneOffsetMs(guessUtc, tz);
  let utcMs = guessUtc - offset1;
  const offset2 = getZoneOffsetMs(utcMs, tz);
  if (offset2 !== offset1) {
    utcMs = guessUtc - offset2;
  }

  // Check whether the requested wall clock actually exists (spring-forward gap detection)
  const roundTrip = getPartsInZone(utcMs, tz);
  const dstGapAdjusted =
    roundTrip.year !== year ||
    roundTrip.month !== month ||
    roundTrip.day !== day ||
    roundTrip.hour !== hour ||
    roundTrip.minute !== minute;

  return { valid: true, utcMs, dstGapAdjusted };
}

export function getShortOffsetLabel(utcMs, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date(utcMs));
    const found = parts.find((p) => p.type === 'timeZoneName');
    return found ? found.value : timeZone;
  } catch {
    return timeZone;
  }
}

export function formatTimeExplicit(utcMs, timeZone, includeSeconds = true) {
  const p = getPartsInZone(utcMs, timeZone);
  const hour24 = p.hour;
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const secPart = includeSeconds ? `:${pad2(p.second)}` : '';
  const time12 = `${hour12}:${pad2(p.minute)}${secPart} ${ampm}`;
  const time24 = `${pad2(hour24)}:${pad2(p.minute)}${secPart}`;

  let tag = '';
  if (hour24 === 0 && p.minute === 0) tag = ' (Midnight)';
  else if (hour24 === 12 && p.minute === 0) tag = ' (Noon)';

  return {
    time12,
    time24,
    tag,
    full12: `${time12}${tag}`,
  };
}

export function formatReadableDateTime(utcMs, timeZone) {
  const datePart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(utcMs));
  const t = formatTimeExplicit(utcMs, timeZone, true);
  const tzOffset = getShortOffsetLabel(utcMs, timeZone);
  return {
    datePart,
    time12: t.full12,
    time24: t.time24,
    tzOffset,
    fullText: `${datePart} at ${t.full12} (${tzOffset})`,
  };
}

export function formatDateStrFromParts(p) {
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function formatTimeStrFromParts(p) {
  return `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
}

export function addCalendarDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getDefaultNewYearTarget(nowMs, timeZone) {
  const tz = timeZone || getLocalTimeZone();
  const p = getPartsInZone(nowMs, tz);
  const nextYear = p.year + 1;
  return {
    eventType: 'new-year',
    dateStr: `${nextYear}-01-01`,
    timeStr: '00:00:00',
    eventName: `New Year ${nextYear}`,
    subtitle: 'Countdown to Midnight',
    celebrationKicker: 'Happy New Year',
    celebrationHero: String(nextYear),
    celebrationText: `Happy New Year ${nextYear}!`,
  };
}

export function getTonightMidnightTarget(nowMs, timeZone) {
  const tz = timeZone || getLocalTimeZone();
  const todayParts = getPartsInZone(nowMs, tz);
  const todayStr = formatDateStrFromParts(todayParts);
  const tomorrowStr = addCalendarDays(todayStr, 1);
  return {
    dateStr: tomorrowStr,
    timeStr: '00:00:00',
  };
}

export function getOffsetMinutesTarget(nowMs, timeZone, addMinutes) {
  const tz = timeZone || getLocalTimeZone();
  const targetMs = Math.ceil((nowMs + addMinutes * 60000) / 1000) * 1000;
  const p = getPartsInZone(targetMs, tz);
  return {
    dateStr: formatDateStrFromParts(p),
    timeStr: `${pad2(p.hour)}:${pad2(p.minute)}:00`,
  };
}

export function computeEffectiveTargetMs(realTargetUtcMs, deliveryMode, streamDelaySec) {
  if (!Number.isFinite(realTargetUtcMs)) return NaN;
  if (deliveryMode === 'facebook-live') {
    const offset = Number(streamDelaySec);
    const safeOffset = Number.isFinite(offset) ? Math.max(-120, Math.min(120, offset)) : 0;
    return realTargetUtcMs - safeOffset * 1000;
  }
  return realTargetUtcMs;
}

export function formatDurationParts(ms) {
  const abs = Math.max(0, Math.floor(Math.abs(ms)));
  const totalSec = Math.floor(abs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const millis = abs % 1000;
  return {
    days,
    hours,
    minutes,
    seconds,
    millis,
    dd: String(days).padStart(2, '0'),
    hh: pad2(hours),
    mm: pad2(minutes),
    ss: pad2(seconds),
    ms2: String(Math.floor(millis / 10)).padStart(2, '0'),
  };
}

export function formatHumanRelative(ms) {
  const abs = Math.abs(ms);
  const totalSec = Math.round(abs / 1000);
  if (totalSec < 5) return 'moments';
  if (totalSec < 60) return `${totalSec}s`;

  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const parts = [];
  if (days > 0) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours > 0) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (minutes > 0 && days < 7) parts.push(`${minutes} min`);
  return parts.length > 0 ? parts.slice(0, 2).join(', ') : `${totalSec}s`;
}

export function analyzeTargetGuardrails({
  dateStr,
  timeStr,
  timeZone,
  eventName,
  eventType = 'new-year',
  deliveryMode,
  streamDelaySec,
  nowUtcMs,
  clockDriftMs = 0,
  useNetworkTime = false,
  driftChecked = false,
}) {
  const localTz = getLocalTimeZone();
  const tz = timeZone || localTz;
  const parsed = wallClockToUtcMs(dateStr, timeStr, tz);
  const alerts = [];

  if (!parsed.valid) {
    alerts.push({
      id: 'INVALID_TARGET',
      severity: 'danger',
      title: 'Invalid Date or Time',
      message: 'Please choose a valid calendar date and clock time.',
      fixAction: 'FIX_JUMP_TONIGHT_MIDNIGHT',
      fixLabel: "Use Tonight's Midnight",
    });
    return {
      valid: false,
      realTargetUtcMs: NaN,
      effectiveTargetUtcMs: NaN,
      remainingMs: 0,
      alerts,
      summaryText: 'Select a valid finish date and time.',
      target12hLabel: '--',
      target24hLabel: '--',
      targetDateLabel: '--',
      tzOffsetLabel: getShortOffsetLabel(nowUtcMs, tz),
      tzComparison: null,
      dualStreamPreview: null,
    };
  }

  const realTargetUtcMs = parsed.utcMs;
  const safeDelay = Number.isFinite(Number(streamDelaySec))
    ? Math.max(-120, Math.min(120, Number(streamDelaySec)))
    : 0;
  const effectiveTargetUtcMs = computeEffectiveTargetMs(realTargetUtcMs, deliveryMode, safeDelay);
  const remainingMs = realTargetUtcMs - nowUtcMs;
  const effectiveRemainingMs = effectiveTargetUtcMs - nowUtcMs;

  const targetReadable = formatReadableDateTime(realTargetUtcMs, tz);
  const todayParts = getPartsInZone(nowUtcMs, tz);
  const todayStr = formatDateStrFromParts(todayParts);
  const tomorrowStr = addCalendarDays(todayStr, 1);

  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  const isMidnightPick = normalizedTime.startsWith('00:00');
  const isNoonPick = normalizedTime.startsWith('12:00');
  const soundsLikeMidnightEvent =
    eventType === 'new-year' ||
    /new\s*year|midnight|nye|12\s*mn|\beve\b/i.test(eventName || '');

  // Natural-language summary
  let dayPrefix = targetReadable.datePart;
  if (dateStr === todayStr) dayPrefix = `Today (${targetReadable.datePart})`;
  else if (dateStr === tomorrowStr) dayPrefix = `Tonight/Tomorrow (${targetReadable.datePart})`;

  const relativePhrase =
    remainingMs >= 0
      ? `in ${formatHumanRelative(remainingMs)}`
      : `${formatHumanRelative(remainingMs)} ago`;

  const summaryText = `${dayPrefix} at ${targetReadable.time12} — ${relativePhrase}`;

  // Alert 1: Midnight Date-Rollover Trap (picked today's 00:00 instead of tomorrow's 00:00)
  const hasMidnightRollover = isMidnightPick && dateStr === todayStr && remainingMs <= 0;
  if (hasMidnightRollover) {
    alerts.push({
      id: 'MIDNIGHT_ROLLOVER',
      severity: 'danger',
      title: 'Midnight Date Trap Detected!',
      message: `12:00 AM (00:00) on ${dateStr} already passed ${formatHumanRelative(remainingMs)} ago. Tonight's midnight is actually ${tomorrowStr} at 12:00 AM.`,
      fixAction: 'FIX_TOMORROW_MIDNIGHT',
      fixLabel: `Fix to ${tomorrowStr} 12:00 AM`,
    });
  }

  // Alert 2: Noon vs Midnight Trap
  if (isNoonPick && soundsLikeMidnightEvent) {
    alerts.push({
      id: 'NOON_TRAP',
      severity: 'danger',
      title: '12:00 PM (Noon) Selected — Did You Mean Midnight?',
      message: '12:00 on a 24-hour clock is NOON (midday). Midnight is 00:00 (12:00 AM). This is the #1 New Year countdown mistake!',
      fixAction: 'FIX_NOON_TO_MIDNIGHT',
      fixLabel: 'Switch to 12:00 AM (00:00) Midnight',
    });
  }

  // Alert 3: Past Target Warning
  if (!hasMidnightRollover && remainingMs <= 0) {
    alerts.push({
      id: 'TARGET_IN_PAST',
      severity: 'warning',
      title: 'Target Time Already Passed',
      message: `This finish time was ${formatHumanRelative(remainingMs)} ago. The countdown is currently showing elapsed time.`,
      fixAction: 'FIX_JUMP_TONIGHT_MIDNIGHT',
      fixLabel: "Jump to Tonight's Midnight",
    });
  }

  // Alert 4: DST Gap Warning
  if (parsed.dstGapAdjusted) {
    alerts.push({
      id: 'DST_GAP',
      severity: 'warning',
      title: 'Daylight Saving Gap',
      message: `The selected wall time does not exist in ${tz} due to a clock jump forward and was adjusted automatically.`,
      fixAction: null,
      fixLabel: '',
    });
  }

  // Alert 5: Wrong Year / Unexpected Far-Away Check
  if (remainingMs > 400 * 86400000) {
    alerts.push({
      id: 'FAR_AWAY_CHECK',
      severity: 'info',
      title: 'Double-Check the Year',
      message: `This target is ${formatHumanRelative(remainingMs)} away (${dateStr}). Make sure the year wasn't set too far ahead.`,
      fixAction: 'FIX_NEW_YEAR',
      fixLabel: 'Reset to Next New Year',
    });
  } else if (remainingMs > 36 * 3600000 && remainingMs < 7 * 86400000) {
    alerts.push({
      id: 'DATE_CHECK',
      severity: 'info',
      title: 'Date Check',
      message: `This target is ${formatHumanRelative(remainingMs)} away (${dayPrefix}). Confirm the date matches your event night.`,
      fixAction: null,
      fixLabel: '',
    });
  }

  // Alert 6: Timezone Mismatch Comparison
  let tzComparison = null;
  if (tz !== localTz) {
    const localReadable = formatReadableDateTime(realTargetUtcMs, localTz);
    tzComparison = {
      targetTz: tz,
      targetText: `${targetReadable.datePart}, ${targetReadable.time12} (${targetReadable.tzOffset})`,
      localTz,
      localText: `${localReadable.datePart}, ${localReadable.time12} (${localReadable.tzOffset})`,
    };
    alerts.push({
      id: 'TIMEZONE_DIFF',
      severity: 'info',
      title: 'Different Timezone Selected',
      message: `Target uses ${tz} (${targetReadable.tzOffset}), which equals ${localReadable.datePart} at ${localReadable.time12} on this device (${localTz}).`,
      fixAction: 'FIX_USE_LOCAL_TZ',
      fixLabel: `Use Device TZ (${localTz})`,
    });
  }

  // Alert 7: Facebook Live Stream Delay Compensation
  let dualStreamPreview = null;
  if (deliveryMode === 'facebook-live' && safeDelay !== 0) {
    const screenZero = formatTimeExplicit(effectiveTargetUtcMs, tz, true);
    const viewerZero = formatTimeExplicit(realTargetUtcMs, tz, true);
    const direction = safeDelay > 0 ? 'EARLIER' : 'LATER';
    const absDelay = Math.abs(safeDelay);
    dualStreamPreview = {
      screenZero12: screenZero.full12,
      screenZero24: screenZero.time24,
      viewerZero12: viewerZero.full12,
      viewerZero24: viewerZero.time24,
      delayLabel: safeDelay > 0 ? `+${safeDelay}s viewer delay` : `${safeDelay}s advance`,
      summary: safeDelay > 0
        ? `On-screen 00:00:00 fires at ${screenZero.full12} (${absDelay}s ${direction}) → Facebook Live viewers celebrate right at ${viewerZero.full12}.`
        : `On-screen 00:00:00 fires at ${screenZero.full12} (${absDelay}s ${direction} than ${viewerZero.full12}).`,
    };
    alerts.push({
      id: 'STREAM_OFFSET_ACTIVE',
      severity: 'warning',
      title: `Facebook Live Offset Active (${safeDelay > 0 ? '-' : '+'}${absDelay}s screen shift)`,
      message: dualStreamPreview.summary,
      fixAction: 'FIX_IN_PERSON',
      fixLabel: 'Switch to In-Person (0s)',
    });
  }

  // Alert 8: Network Clock Drift
  if (driftChecked && Math.abs(clockDriftMs) >= 1500) {
    const absSec = (Math.abs(clockDriftMs) / 1000).toFixed(1);
    const fastOrSlow = clockDriftMs < 0 ? 'fast (ahead)' : 'slow (behind)';
    alerts.push({
      id: 'CLOCK_DRIFT',
      severity: 'warning',
      title: `Device Clock is ${absSec}s ${fastOrSlow}`,
      message: useNetworkTime
        ? `Network time compensation is ON, correcting your countdown by ${absSec}s automatically.`
        : `Your device clock differs from network time by ${absSec}s. Enable compensation for exact midnight accuracy.`,
      fixAction: useNetworkTime ? null : 'FIX_ENABLE_NET_TIME',
      fixLabel: 'Compensate with Network Time',
    });
  }

  return {
    valid: true,
    realTargetUtcMs,
    effectiveTargetUtcMs,
    remainingMs,
    effectiveRemainingMs,
    alerts,
    summaryText,
    targetDateLabel: targetReadable.datePart,
    target12hLabel: targetReadable.time12,
    target24hLabel: targetReadable.time24,
    tzOffsetLabel: targetReadable.tzOffset,
    tzComparison,
    dualStreamPreview,
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

export async function syncNetworkTime() {
  // Tier 1: time.now millisecond JSON (verified CORS)
  try {
    const t0 = Date.now();
    const res = await fetchWithTimeout('https://time.now/developer/api/timezone/Etc/UTC');
    const t1 = Date.now();
    if (res.ok) {
      const data = await res.json();
      const serverMs = Date.parse(data.utc_datetime || data.datetime);
      if (Number.isFinite(serverMs)) {
        const rttMs = t1 - t0;
        const estimatedNow = serverMs + rttMs / 2;
        return {
          ok: true,
          driftMs: Math.round(estimatedNow - t1),
          source: 'time.now (UTC)',
          rttMs,
          checkedAt: t1,
        };
      }
    }
  } catch {
    // Fall through to tier 2
  }

  // Tier 2: Cloudflare edge trace (verified Access-Control-Allow-Origin: *)
  try {
    const t0 = Date.now();
    const res = await fetchWithTimeout('https://cloudflare.com/cdn-cgi/trace');
    const t1 = Date.now();
    if (res.ok) {
      const text = await res.text();
      const match = /ts=([\d.]+)/.exec(text);
      if (match) {
        const serverMs = Number(match[1]) * 1000;
        if (Number.isFinite(serverMs)) {
          const rttMs = t1 - t0;
          const estimatedNow = serverMs + rttMs / 2;
          return {
            ok: true,
            driftMs: Math.round(estimatedNow - t1),
            source: 'Cloudflare Edge',
            rttMs,
            checkedAt: t1,
          };
        }
      }
    }
  } catch {
    // Fall through to tier 3
  }

  // Tier 3: Same-origin HTTP Date header (works on GitHub Pages Fastly edge)
  try {
    const t0 = Date.now();
    const res = await fetchWithTimeout(`./manifest.webmanifest?t=${Date.now()}`, { method: 'HEAD' });
    const t1 = Date.now();
    const dateHdr = res.headers.get('date');
    if (dateHdr) {
      const serverMs = Date.parse(dateHdr);
      if (Number.isFinite(serverMs)) {
        const rttMs = t1 - t0;
        // HTTP Date header is truncated to whole seconds; add +500ms midpoint
        const estimatedNow = serverMs + 500 + rttMs / 2;
        return {
          ok: true,
          driftMs: Math.round(estimatedNow - t1),
          source: 'Host HTTP Date',
          rttMs,
          checkedAt: t1,
        };
      }
    }
  } catch {
    // Offline fallback
  }

  return {
    ok: false,
    error: 'Offline or blocked — using device clock',
  };
}
