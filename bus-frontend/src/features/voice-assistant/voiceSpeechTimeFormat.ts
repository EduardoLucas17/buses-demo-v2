/**
 * Hora legible para TTS (evita 21:00 / «21 en punto»).
 */

export function formatKioskVoiceClock12h(hour24: number, minute: number, lang: string): string {
  const lc = (lang || 'es').toLowerCase();
  const isEn = lc.startsWith('en');
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  if (isEn) {
    const suf = hour24 >= 12 ? 'PM' : 'AM';
    if (minute === 0) return `${h12} ${suf}`;
    return `${h12}:${String(minute).padStart(2, '0')} ${suf}`;
  }
  /** Sin puntos ni espacio antes de am/pm: el TTS no corta en «p.» «m.» ni suena «9 p, m». */
  const suf = hour24 >= 12 ? 'pm' : 'am';
  if (minute === 0) return `${h12}${suf}`;
  return `${h12}:${String(minute).padStart(2, '0')}${suf}`;
}

export function formatKioskVoiceClockFromDepartureString(departureTime: string | undefined, lang: string): string {
  if (!departureTime?.trim()) return '';
  const m = departureTime.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return departureTime.trim();
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || h < 0 || h > 23 || !Number.isFinite(min) || min < 0 || min > 59) {
    return departureTime.trim();
  }
  return formatKioskVoiceClock12h(h, min, lang);
}
