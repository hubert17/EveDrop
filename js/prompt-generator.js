export const ASPECT_PRESETS = [
  { id: 'auto', label: 'This Device (Auto)', desc: 'Matches your screen' },
  { id: '16:9', label: '16:9', desc: 'TV / Desktop / FB Live', targetHint: '1920×1080 landscape' },
  { id: '9:16', label: '9:16', desc: 'Mobile Vertical / Reels', targetHint: '1080×1920 portrait' },
  { id: '4:3', label: '4:3', desc: 'Tablet / Projector', targetHint: '1600×1200 landscape' },
  { id: '1:1', label: '1:1', desc: 'Square Display', targetHint: '1440×1440 square' },
  { id: '21:9', label: '21:9', desc: 'Ultrawide Stage LED', targetHint: '2560×1080 ultrawide' },
];

export const ART_STYLES = [
  {
    id: 'cinematic-fireworks',
    label: 'Cinematic Fireworks',
    desc: 'dramatic cinematic night photography with glowing distant fireworks, rich depth of field, atmospheric haze, ultra-crisp 4K lighting',
  },
  {
    id: 'luxury-3d',
    label: 'Luxury 3D Glass & Gold',
    desc: 'luxury 3D rendered abstract composition with dark translucent glass shapes, brushed champagne gold accents, soft volumetric rim lighting, refined studio polish',
  },
  {
    id: 'photorealistic-event',
    label: 'Photorealistic Event',
    desc: 'photorealistic event photography aesthetic, warm tungsten string lights, soft lens bokeh, natural shadows, authentic celebration energy',
  },
  {
    id: 'neon-cyberpunk',
    label: 'Neon Cyberpunk',
    desc: 'futuristic cyberpunk night skyline with glowing cyan and magenta light reflections, sleek atmospheric fog, high-energy modern aesthetic',
  },
  {
    id: 'festive-bokeh',
    label: 'Cozy Festive Bokeh',
    desc: 'dreamy out-of-focus celebration backdrop filled with warm golden and amber circular bokeh lights, velvety shadows, inviting party mood',
  },
  {
    id: 'minimal-editorial',
    label: 'Minimalist Editorial',
    desc: 'clean minimalist editorial design backdrop with subtle organic gradients, refined light texture, generous negative space, timeless sophistication',
  },
  {
    id: 'illustrated-anime',
    label: 'Illustrated / Anime',
    desc: 'painterly high-detail anime background illustration in cinematic evening light, expressive glowing sky, crisp clouds, magical festive sparkle',
  },
];

export const ATTACH_ROLES = [
  {
    id: 'portrait',
    label: 'Blend portrait / group photo',
    instruction: 'naturally blend the person/group from the attached portrait photo into the lower edge or side foreground with seamless rim lighting that matches the background — keep faces fully clear and do not block the center countdown zone',
  },
  {
    id: 'logo',
    label: 'Integrate event / brand logo',
    instruction: 'cleanly integrate the attached event or brand logo without distorting its colors, proportions, or details, placing it subtly near the upper center or top margin so it harmonizes with the ambient lighting',
  },
  {
    id: 'composite',
    label: 'Merge multiple attached images',
    instruction: 'seamlessly composite and merge all attached images into one cohesive scene with unified lighting direction, consistent perspective, smooth blended edges, and matching color grading so nothing looks pasted on',
  },
  {
    id: 'style',
    label: 'Match reference style & palette',
    instruction: 'match the color palette, artistic mood, lighting feel, and visual texture of the attached style reference image',
  },
  {
    id: 'venue',
    label: 'Enhance venue photo',
    instruction: 'preserve the architecture and layout of the attached venue/location photo while enhancing it with dramatic evening celebration lighting, soft atmospheric depth, and distant festive fireworks',
  },
];

const STANDARD_RATIOS = [
  { id: '9:16', value: 9 / 16, orientation: 'portrait', hint: '1080×1920 vertical phone' },
  { id: '3:4', value: 3 / 4, orientation: 'portrait', hint: '1200×1600 portrait tablet' },
  { id: '1:1', value: 1, orientation: 'square', hint: '1440×1440 square' },
  { id: '4:3', value: 4 / 3, orientation: 'landscape', hint: '1600×1200 tablet/projector' },
  { id: '16:10', value: 16 / 10, orientation: 'landscape', hint: '1920×1200 laptop' },
  { id: '16:9', value: 16 / 9, orientation: 'landscape', hint: '1920×1080 TV/desktop/FB Live' },
  { id: '21:9', value: 21 / 9, orientation: 'ultrawide', hint: '2560×1080 ultrawide stage' },
];

export function detectDeviceAspectRatio() {
  const sw = window.screen ? window.screen.width : window.innerWidth;
  const sh = window.screen ? window.screen.height : window.innerHeight;
  const vw = window.innerWidth || sw;
  const vh = window.innerHeight || sh;

  // Prefer actual viewport orientation if the user rotated their device or resized a window
  let w = sw;
  let h = sh;
  if ((vh > vw && sw > sh) || (vw > vh && sh > sw)) {
    w = sh;
    h = sw;
  }
  const actual = h > 0 ? w / h : 16 / 9;

  let closest = STANDARD_RATIOS[5];
  let bestDiff = Infinity;
  for (const r of STANDARD_RATIOS) {
    const diff = Math.abs(Math.log(actual / r.value));
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = r;
    }
  }

  return {
    width: Math.round(w),
    height: Math.round(h),
    viewportW: Math.round(vw),
    viewportH: Math.round(vh),
    standardRatio: closest.id,
    orientation: closest.orientation,
    hint: closest.hint,
    label: `${Math.round(w)}×${Math.round(h)} (${closest.id} ${closest.orientation})`,
  };
}

export function resolveAspectInfo(aspectPreset, deviceAspect) {
  if (!aspectPreset || aspectPreset === 'auto') {
    return {
      ratio: deviceAspect.standardRatio,
      desc: `${deviceAspect.standardRatio} ${deviceAspect.orientation} (matched to this device: ${deviceAspect.width}×${deviceAspect.height})`,
    };
  }
  const found = ASPECT_PRESETS.find((p) => p.id === aspectPreset);
  return {
    ratio: aspectPreset,
    desc: found && found.targetHint
      ? `${aspectPreset} (${found.targetHint} — ${found.desc})`
      : aspectPreset,
  };
}

export function buildAiImagePrompt({
  eventName,
  theme,
  textColor,
  accentColor,
  promptConfig,
  deviceAspect,
}) {
  const aspectInfo = resolveAspectInfo(promptConfig.aspectPreset, deviceAspect);
  const styleObj = ART_STYLES.find((s) => s.id === promptConfig.styleId) || ART_STYLES[0];
  const eventLabel = (eventName || 'New Year Celebration').trim();
  const specifics = (promptConfig.specifics || '').trim();

  const lines = [];

  lines.push(
    `Create a full-bleed background wallpaper artwork designed specifically for a live "${eventLabel}" fullscreen countdown display.`
  );

  lines.push(`Visual style: ${styleObj.desc}.`);

  if (specifics) {
    lines.push(`Specific scene details: ${specifics}.`);
  }

  lines.push(
    `Color palette & mood: ${theme.promptMood}, incorporating accent tone ${accentColor || theme.accentColor} to complement foreground typography in ${textColor || theme.textColor}.`
  );

  const contrastAdvice = theme.isLight
    ? 'Keep the central 40% of the frame bright, airy, soft, and visually calm (clean negative space) so dark overlaid countdown numbers stay effortlessly readable from across a room.'
    : 'Keep the central 40% of the frame darker, softly diffused, and uncluttered (clean negative space) so bright overlaid countdown numbers stay effortlessly readable from across a room. Place fireworks, details, highlights, and decorative elements mainly around the outer perimeter, sky edges, and lower horizon.';
  lines.push(`Composition for readability: ${contrastAdvice}`);

  lines.push(`Aspect ratio & framing: ${aspectInfo.desc}. Edge-to-edge composition with zero borders, frames, or letterbox bars.`);

  if (promptConfig.attachEnabled) {
    const countLabel =
      promptConfig.attachCount === '3+'
        ? 'multiple (3+) attached reference images'
        : promptConfig.attachCount === '2'
          ? 'the 2 attached reference images'
          : 'the attached reference image';

    const selectedRoles = ATTACH_ROLES.filter((r) =>
      Array.isArray(promptConfig.attachRoles) && promptConfig.attachRoles.includes(r.id)
    );

    const mergeParts = [];
    mergeParts.push(`Using ${countLabel}:`);
    if (selectedRoles.length > 0) {
      for (const r of selectedRoles) {
        mergeParts.push(`- ${r.instruction}.`);
      }
    } else {
      mergeParts.push('- seamlessly integrate and blend the attached image(s) with matching lighting and color grading while keeping the center countdown zone uncluttered.');
    }
    const attachNotes = (promptConfig.attachNotes || '').trim();
    if (attachNotes) {
      mergeParts.push(`- Additional merge instructions: ${attachNotes}.`);
    }
    lines.push(mergeParts.join('\n'));
  }

  if (promptConfig.noTextInImage) {
    lines.push(
      'CRITICAL: Do NOT include any text, words, letters, dates, numbers, clocks, countdown timers, logos (unless explicitly attached), UI elements, or watermarks anywhere in the image.'
    );
  } else {
    lines.push(
      `Optionally include subtle, tasteful decorative lettering for "${eventLabel}" placed near the very top edge so the center stays clear for live countdown digits.`
    );
  }

  let output = lines.join('\n\n');

  if (promptConfig.midjourneyFlags) {
    const noFlag = promptConfig.noTextInImage
      ? ' --no text, letters, numbers, clock, countdown, timer, watermark, border'
      : '';
    output += `\n\n--ar ${aspectInfo.ratio} --stylize 250${noFlag}`;
  }

  return output;
}
