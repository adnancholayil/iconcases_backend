const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Normalize a user-supplied email or Indian mobile number.
 * Returns { channel: 'email'|'phone', value, display, digits? } or null.
 */
function normalizeIdentifier(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Email detection
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase();
    if (!EMAIL_REGEX.test(email) || email.length > 160) return null;
    return {
      channel: 'email',
      value: email,
      display: email,
    };
  }

  // Phone detection (supports "9876543210", "98765 43210", "+91 98765-43210", "09876543210")
  let digits = trimmed.replace(/[\s\-().+]/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!INDIAN_MOBILE_REGEX.test(digits)) return null;

  return {
    channel: 'phone',
    value: `+91${digits}`,
    digits,
    display: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
  };
}

/**
 * Mask identifier for privacy in UI hints.
 */
function maskIdentifier(parsed) {
  if (!parsed) return '';
  if (parsed.channel === 'email') {
    const [local, domain] = parsed.value.split('@');
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
  }
  const d = parsed.digits || parsed.value.replace('+91', '');
  return `+91 ${d.slice(0, 2)}*** **${d.slice(7)}`;
}

module.exports = { normalizeIdentifier, maskIdentifier };
