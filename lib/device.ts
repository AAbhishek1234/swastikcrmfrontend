/**
 * Agents may use the CRM only on a laptop or desktop; admins may use any device.
 * The backend checks this on every request; this browser-side check also catches iPads,
 * which present themselves to servers as a Mac.
 */
export const DEVICE_BLOCKED_KEY = 'crm-device-blocked';
export const LAPTOP_ONLY_CODE = 'LAPTOP_ONLY';
export const LAPTOP_ONLY_MESSAGE = 'Access Denied! Your device is not authorized to access the CRM system.';

const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Tablet|Opera Mini|IEMobile|webOS|BlackBerry|BB10|Silk|Kindle|KFAPWI|PlayBook/i;

export function isPhoneOrTablet(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile) return true;
  if (MOBILE_UA.test(nav.userAgent)) return true;
  // iPad in its default "desktop website" mode reports a Mac, but Macs have no touch screen.
  // Android phones in "Desktop site" mode report Linux with a touch screen.
  return /Macintosh|X11; Linux/.test(nav.userAgent) && !/CrOS/.test(nav.userAgent) && nav.maxTouchPoints > 1;
}
