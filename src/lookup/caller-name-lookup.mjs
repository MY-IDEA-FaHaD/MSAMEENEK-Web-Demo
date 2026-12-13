/**
 * Wsh caller-name lookup domain core.
 *
 * This module has no database, network, storage, or platform permissions.
 * A future, approved adapter may provide contributions through the provider
 * interface. Contributor identifiers are internal-only and never returned.
 */

const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/u;
const SEPARATORS = /[\s().-]/gu;

function toWesternDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/gu, (digit) => {
    const code = digit.codePointAt(0);
    const western = code >= 0x06f0 ? code - 0x06f0 : code - 0x0660;
    return String(western);
  });
}

export function normalizePhoneNumber(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Phone number must be a string.');
  }

  let value = toWesternDigits(input)
    .replace(/[\u200e\u200f\u202a-\u202e]/gu, '')
    .trim()
    .replace(SEPARATORS, '');

  if (value.startsWith('00')) value = `+${value.slice(2)}`;

  if (/^05\d{8}$/u.test(value)) {
    value = `+966${value.slice(1)}`;
  } else if (/^5\d{8}$/u.test(value)) {
    value = `+966${value}`;
  } else if (/^9665\d{8}$/u.test(value)) {
    value = `+${value}`;
  }

  if (!E164_PATTERN.test(value)) {
    throw new RangeError('Phone number is not a valid international E.164 number.');
  }

  return value;
}

function normalizeDisplayLabel(value) {
  if (typeof value !== 'string') return null;
  const label = value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (!label || label.length > 60 || CONTROL_CHARS.test(label)) return null;
  return label;
}

function labelKey(value) {
  return value.normalize('NFKC').toLocaleLowerCase('und').replace(/\s+/gu, ' ').trim();
}

function toIsoTimestamp(value) {
  const timestamp = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function latestTimestamp(current, candidate) {
  if (!current) return candidate;
  if (!candidate) return current;
  return Date.parse(candidate) > Date.parse(current) ? candidate : current;
}

export function createCallerNameLookup({
  provider,
  minimumIndependentContributions,
  maximumResults = 5,
} = {}) {
  if (!provider || typeof provider.findContributionsByPhone !== 'function') {
    throw new TypeError('A lookup provider with findContributionsByPhone is required.');
  }
  if (!Number.isInteger(minimumIndependentContributions) || minimumIndependentContributions < 2) {
    throw new RangeError('minimumIndependentContributions must be an integer of at least 2.');
  }
  if (!Number.isInteger(maximumResults) || maximumResults < 1 || maximumResults > 20) {
    throw new RangeError('maximumResults must be an integer from 1 to 20.');
  }

  return Object.freeze({
    async lookup(rawPhoneNumber) {
      let phoneNumber;
      try {
        phoneNumber = normalizePhoneNumber(rawPhoneNumber);
      } catch {
        return Object.freeze({ status: 'invalid_input', results: [] });
      }

      let contributions;
      try {
        contributions = await provider.findContributionsByPhone(phoneNumber);
      } catch {
        return Object.freeze({ status: 'unavailable', results: [] });
      }

      if (!Array.isArray(contributions)) {
        return Object.freeze({ status: 'unavailable', results: [] });
      }

      const seenContributionIds = new Set();
      const grouped = new Map();

      for (const contribution of contributions) {
        if (!contribution || typeof contribution !== 'object') continue;
        if (contribution.moderationStatus !== 'approved' || contribution.hidden === true) continue;

        const displayLabel = normalizeDisplayLabel(contribution.displayLabel);
        const contributionId = typeof contribution.contributionId === 'string'
          ? contribution.contributionId.trim()
          : '';
        const contributorKey = typeof contribution.contributorKey === 'string'
          ? contribution.contributorKey.trim()
          : '';

        // We cannot assert independent contributions without both opaque IDs.
        if (!displayLabel || !contributionId || !contributorKey) continue;
        if (seenContributionIds.has(contributionId)) continue;
        seenContributionIds.add(contributionId);

        const key = labelKey(displayLabel);
        let group = grouped.get(key);
        if (!group) {
          group = {
            displayLabel,
            contributors: new Set(),
            lastContributionAt: null,
          };
          grouped.set(key, group);
        }

        // One contributor counts once per normalized label, no matter how
        // often that contributor submits it.
        if (!group.contributors.has(contributorKey)) {
          group.contributors.add(contributorKey);
        }

        group.lastContributionAt = latestTimestamp(
          group.lastContributionAt,
          toIsoTimestamp(contribution.createdAt),
        );
      }

      const eligible = [...grouped.values()]
        .filter(group => group.contributors.size >= minimumIndependentContributions)
        .map(group => ({
          displayLabel: group.displayLabel,
          independentContributionCount: group.contributors.size,
          lastContributionAt: group.lastContributionAt,
        }))
        .sort((a, b) =>
          b.independentContributionCount - a.independentContributionCount
          || (Date.parse(b.lastContributionAt || 0) - Date.parse(a.lastContributionAt || 0))
          || a.displayLabel.localeCompare(b.displayLabel, 'ar'),
        )
        .slice(0, maximumResults);

      if (eligible.length > 0) {
        return Object.freeze({
          status: 'results',
          sourceDescription: 'مساهمات مستخدمي مسمّينك',
          results: Object.freeze(eligible.map(item => Object.freeze(item))),
        });
      }

      if (grouped.size > 0) {
        return Object.freeze({
          status: 'insufficient_data',
          results: [],
          minimumIndependentContributions,
        });
      }

      return Object.freeze({ status: 'no_data', results: [] });
    },
  });
}
