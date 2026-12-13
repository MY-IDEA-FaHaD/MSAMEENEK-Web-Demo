/**
 * WhatsApp click-to-chat helpers for Wsh.
 *
 * No WhatsApp API, contacts, account access, network request, or message sending.
 * Produces the official wa.me universal-link format from a user-entered number.
 */

export const DEFAULT_COUNTRY_CODE = '+966';
export const MAX_RECENT_WHATSAPP_CHATS = 8;

const E164_PATTERN = /^\+[1-9]\d{7,14}$/u;
const COUNTRY_CODE_PATTERN = /^\+[1-9]\d{0,2}$/u;
const PRESENTATION_SEPARATORS = /[\s().-]/gu;
const DIRECTIONAL_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

function toWesternDigits(value) {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/gu, digit => {
    const codePoint = digit.codePointAt(0);
    return String(codePoint >= 0x06f0 ? codePoint - 0x06f0 : codePoint - 0x0660);
  });
}

function cleanPhoneInput(value) {
  return toWesternDigits(value)
    .replace(DIRECTIONAL_MARKS, '')
    .trim()
    .replace(PRESENTATION_SEPARATORS, '');
}

function validateCountryCode(countryCode) {
  if (typeof countryCode !== 'string' || !COUNTRY_CODE_PATTERN.test(countryCode)) {
    throw new RangeError('Country calling code must be written as + followed by 1 to 3 digits.');
  }
  return countryCode.slice(1);
}

/**
 * Normalize a user-entered local or international number into E.164.
 * A leading national trunk zero is removed when a local number is supplied.
 * Full international numbers beginning with + or 00 keep their own country code.
 */
export function normalizeWhatsAppPhoneNumber(input, countryCode = DEFAULT_COUNTRY_CODE) {
  if (typeof input !== 'string') {
    throw new TypeError('Phone number must be a string.');
  }

  const selectedCountryDigits = validateCountryCode(countryCode);
  const value = cleanPhoneInput(input);
  if (!value) throw new RangeError('Enter a phone number.');

  let internationalDigits;
  if (value.startsWith('+')) {
    internationalDigits = value.slice(1);
  } else if (value.startsWith('00')) {
    internationalDigits = value.slice(2);
  } else {
    if (!/^\d+$/u.test(value)) {
      throw new RangeError('Use digits only, with an optional leading + or 00.');
    }

    // Pasted numbers that already contain the selected country code are not
    // prefixed a second time.
    if (value.startsWith(selectedCountryDigits) && value.length > selectedCountryDigits.length + 6) {
      internationalDigits = value;
    } else {
      const nationalDigits = value.startsWith('0') ? value.slice(1) : value;
      if (nationalDigits.length < 6) {
        throw new RangeError('Local phone number must contain at least 6 digits after the trunk prefix.');
      }
      internationalDigits = selectedCountryDigits + nationalDigits;
    }
  }

  if (!/^\d+$/u.test(internationalDigits) || !/^([1-9])\d{7,14}$/u.test(internationalDigits)) {
    throw new RangeError('Phone number must contain 8 to 15 international digits and start with a non-zero digit.');
  }

  return `+${internationalDigits}`;
}

/** Build the official WhatsApp universal-link form; no message is pre-filled. */
export function buildWhatsAppClickToChatUrl(input, countryCode = DEFAULT_COUNTRY_CODE) {
  const normalized = normalizeWhatsAppPhoneNumber(input, countryCode);
  return `https://wa.me/${normalized.slice(1)}`;
}

function normalizeTimestamp(value) {
  const timestamp = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (!Number.isFinite(timestamp)) throw new TypeError('Recent chat timestamp must be a valid date.');
  return new Date(timestamp).toISOString();
}

/**
 * Add/update a recently-opened number without persisting it.
 * The caller owns the returned array; this module has no storage access.
 */
export function addRecentWhatsAppChat(
  recentChats,
  phoneNumber,
  openedAt = Date.now(),
  maxEntries = MAX_RECENT_WHATSAPP_CHATS,
) {
  if (!Array.isArray(recentChats)) throw new TypeError('Recent chats must be an array.');
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 50) {
    throw new RangeError('Maximum recent chat count must be from 1 to 50.');
  }

  const normalizedNumber = normalizeWhatsAppPhoneNumber(phoneNumber);
  const timestamp = normalizeTimestamp(openedAt);
  const existing = recentChats
    .filter(entry => entry && typeof entry === 'object')
    .filter(entry => {
      try {
        return normalizeWhatsAppPhoneNumber(entry.phoneNumber) !== normalizedNumber;
      } catch {
        return false;
      }
    })
    .slice(0, maxEntries - 1);

  return Object.freeze([
    Object.freeze({ phoneNumber: normalizedNumber, openedAt: timestamp }),
    ...existing.map(entry => Object.freeze({
      phoneNumber: normalizeWhatsAppPhoneNumber(entry.phoneNumber),
      openedAt: normalizeTimestamp(entry.openedAt),
    })),
  ]);
}

export function removeRecentWhatsAppChat(recentChats, phoneNumber) {
  if (!Array.isArray(recentChats)) throw new TypeError('Recent chats must be an array.');
  const normalizedNumber = normalizeWhatsAppPhoneNumber(phoneNumber);
  return Object.freeze(recentChats.filter(entry => {
    try {
      return normalizeWhatsAppPhoneNumber(entry?.phoneNumber) !== normalizedNumber;
    } catch {
      return false;
    }
  }));
}
