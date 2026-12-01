/** Extracts coordinates from the common Google Maps / OSM link formats. */
export function parseMapsLink(text: string): { lat: number; lng: number } | null {
  const s = decodeURIComponent(text.trim());
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, // exact place pin
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, // map viewport
    /[?&](?:q|query|ll|center|destination)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/, // "40.37, 49.84"
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}
