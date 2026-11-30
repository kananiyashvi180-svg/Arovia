/**
 * Arovia Hospital Contact Verification and Dialer Utility
 *
 * Enforces strict phone verification rules:
 * - Reject emergency helplines (108, 112, 1066, etc.) masquerading as hospital switchboard numbers.
 * - Reject placeholder or fabricated numbers (e.g. repeating patterns, 2800 108 108).
 * - Validate genuine Indian landline / healthcare switchboard / ambulance numbers.
 */

export function isValidHospitalPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const trimmed = phone.trim();

  // 1. Strictly reject national / brand emergency helpline shortcodes
  const emergencyNumbers = ['108', '112', '100', '101', '102', '911', '1066', '0'];
  if (emergencyNumbers.includes(trimmed)) return false;

  // 2. Strictly reject placeholder, demo, or repeating patterns
  const invalidPatterns = [
    '108 108',
    '2800 108',
    '123456',
    '000000',
    '111111',
    '999999',
    'unknown',
    'n/a',
    'none',
  ];
  if (invalidPatterns.some((pattern) => trimmed.toLowerCase().includes(pattern))) {
    return false;
  }

  // 3. Check digit count (Indian landlines with STD code or mobiles: 8 to 13 digits)
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 13) {
    return false;
  }

  return true;
}

/**
 * Format phone string safely for the device's native dialer URI (tel:)
 */
export function cleanDialerPhone(phone) {
  if (!isValidHospitalPhone(phone)) return null;
  return phone.replace(/[^0-9+]/g, '');
}

/**
 * Normalize verified main hospital phone vs dedicated ambulance contact metadata.
 * Never falls back or disguises a general hospital number as an ambulance number.
 */
export function getHospitalCallMeta(hospital) {
  const rawMain = hospital?.phone || hospital?.contactNumber || null;
  const mainDialer = cleanDialerPhone(rawMain);
  const hasHospitalPhone = Boolean(hospital?.isPhoneVerified && mainDialer);

  const rawAmbulance = hospital?.ambulancePhone || null;
  const ambulanceDialer = cleanDialerPhone(rawAmbulance);
  const hasAmbulancePhone = Boolean(hospital?.isAmbulanceVerified && ambulanceDialer);

  return {
    hasHospitalPhone,
    hospitalPhone: hasHospitalPhone ? rawMain : null,
    hospitalDialer: hasHospitalPhone ? mainDialer : null,
    phoneSource: hasHospitalPhone ? (hospital?.phoneSource || null) : null,
    phoneVerifiedAt: hasHospitalPhone ? (hospital?.phoneVerifiedAt || null) : null,
    hasAmbulancePhone,
    ambulancePhone: hasAmbulancePhone ? rawAmbulance : null,
    ambulanceDialer: hasAmbulancePhone ? ambulanceDialer : null,
    ambulanceSource: hasAmbulancePhone ? (hospital?.ambulanceSource || null) : null,
    ambulanceVerifiedAt: hasAmbulancePhone ? (hospital?.ambulanceVerifiedAt || null) : null,
  };
}

/**
 * Format verification timestamp for display without failing on missing/invalid dates.
 */
export function formatVerifiedDate(dateValue) {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}
