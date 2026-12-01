const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const OFFICIAL_ISSUER_HINTS = {
  FIRE_NOC: ['delhi fire', 'dfs', 'fire service', 'noc', 'fire safety'],
  STRUCTURAL_STABILITY: ['structural', 'engineer', 'mcd', 'stability', 'dda'],
  SANCTIONED_BUILDING_PLAN: ['mcd', 'dda', 'sanction', 'building plan', 'municipal'],
  ELECTRICITY_CONNECTION: ['bses', 'tpddl', 'tata power', 'rajdhani', 'yamuna', 'electricity'],
  WATER_SUPPLY_DOC: ['delhi jal board', 'djb', 'jal board', 'water'],
  OTHER: ['delhi', 'government', 'govt', 'certificate'],
};

const REF_PATTERNS = {
  FIRE_NOC: /^(DFS|F6|DELHI-FIRE)[-\/A-Z0-9]{4,}$/i,
  STRUCTURAL_STABILITY: /^(MCD|STR|ENG)[-\/A-Z0-9]{4,}$/i,
  SANCTIONED_BUILDING_PLAN: /^(MCD|DDA|SBP)[-\/A-Z0-9]{4,}$/i,
  ELECTRICITY_CONNECTION: /^(CA|BSES|TPDDL)[-\/A-Z0-9]{4,}$/i,
  WATER_SUPPLY_DOC: /^(KNO|DJB)[-\/A-Z0-9]{4,}$/i,
};

/**
 * Automated Computer-Vision & Document Format Pre-Check.
 * IMPORTANT (per PROTÉGÉ spec): AI ONLY flags potential anomalies or format mismatches.
 * A human verifier MUST make the final verification decision.
 */
async function runAiDocumentPrecheck({
  filePath,
  mimeType,
  fileSize,
  docType,
  issuerName,
  referenceNumber,
  issuedAt,
  expiresAt,
}) {
  const flags = [];

  // 1. Metadata & expiry checks
  if (!referenceNumber || referenceNumber.trim().length < 5) {
    flags.push({
      code: 'MISSING_REFERENCE_NUMBER',
      severity: 'HIGH',
      message: 'Official reference / certificate / CA / K.No number is missing or too short.',
    });
  } else if (REF_PATTERNS[docType] && !REF_PATTERNS[docType].test(referenceNumber.trim())) {
    flags.push({
      code: 'REFERENCE_FORMAT_MISMATCH',
      severity: 'MEDIUM',
      message: `Reference "${referenceNumber}" does not match expected official Delhi format prefix for ${docType}.`,
    });
  }

  const hints = OFFICIAL_ISSUER_HINTS[docType] || OFFICIAL_ISSUER_HINTS.OTHER;
  const issuerLower = (issuerName || '').toLowerCase();
  if (!issuerName || !hints.some((h) => issuerLower.includes(h))) {
    flags.push({
      code: 'ISSUER_MISMATCH',
      severity: 'MEDIUM',
      message: `Issuer "${issuerName || 'Unspecified'}" does not match expected Delhi authority (${hints.slice(0, 3).join(', ')}).`,
    });
  }

  if (expiresAt) {
    const expDate = new Date(expiresAt);
    if (Number.isNaN(expDate.getTime()) || expDate < new Date()) {
      flags.push({
        code: 'EXPIRED_OR_INVALID_EXPIRY',
        severity: 'HIGH',
        message: 'Document expiry date is already in the past or invalid.',
      });
    }
  } else if (docType === 'FIRE_NOC' || docType === 'STRUCTURAL_STABILITY') {
    flags.push({
      code: 'MISSING_EXPIRY_DATE',
      severity: 'MEDIUM',
      message: 'Safety clearances (DFS Fire NOC / Structural Stability) require an explicit renewal/expiry date.',
    });
  }

  if (issuedAt && expiresAt && new Date(issuedAt) >= new Date(expiresAt)) {
    flags.push({
      code: 'DATE_INCONSISTENCY',
      severity: 'HIGH',
      message: 'Issue date is on or after expiry date.',
    });
  }

  // 2. File content & computer-vision checks
  if (fileSize < 5 * 1024) {
    flags.push({
      code: 'LOW_FILESIZE_SUSPECT',
      severity: 'MEDIUM',
      message: 'File size is unusually small (<5 KB) for an official scanned document.',
    });
  }

  if (filePath && fs.existsSync(filePath)) {
    if (mimeType === 'application/pdf') {
      const buf = fs.readFileSync(filePath);
      const header = buf.subarray(0, 8).toString('utf8');
      if (!header.startsWith('%PDF-')) {
        flags.push({
          code: 'INVALID_PDF_HEADER',
          severity: 'HIGH',
          message: 'File claims to be PDF but lacks valid %PDF- binary header (possible tampered extension).',
        });
      }
      const asciiSlice = buf.toString('latin1', 0, Math.min(buf.length, 250000));
      if (/photoshop|canva|gimp|ilovepdf|sejda/i.test(asciiSlice)) {
        flags.push({
          code: 'EDITING_SOFTWARE_SIGNATURE',
          severity: 'HIGH',
          message: 'PDF metadata contains consumer image/PDF editor traces (Photoshop/Canva/GIMP/editor).',
        });
      }
    } else if (mimeType && mimeType.startsWith('image/')) {
      try {
        const image = sharp(filePath);
        const meta = await image.metadata();
        const stats = await image.stats();

        if ((meta.width || 0) < 500 || (meta.height || 0) < 500) {
          flags.push({
            code: 'LOW_RESOLUTION_IMAGE',
            severity: 'MEDIUM',
            message: `Image resolution (${meta.width}x${meta.height}) is too low to verify official seal/stamps clearly.`,
          });
        }

        // Check if image is nearly blank or solid color (low channel std deviation)
        const avgStd =
          stats.channels.reduce((sum, ch) => sum + (ch.stdev || 0), 0) / Math.max(1, stats.channels.length);
        if (avgStd < 12) {
          flags.push({
            code: 'BLANK_OR_UNREADABLE_SCAN',
            severity: 'HIGH',
            message: `Very low visual contrast/detail (stddev=${avgStd.toFixed(1)}). Document may be blank or obscured.`,
          });
        }

        // Check EXIF / Software tag if present
        if (meta.exif) {
          const exifStr = meta.exif.toString('latin1');
          if (/photoshop|canva|snapseed|picsart|gimp/i.test(exifStr)) {
            flags.push({
              code: 'IMAGE_EDITOR_EXIF_DETECTED',
              severity: 'HIGH',
              message: 'Image EXIF metadata indicates post-processing in graphic editing software.',
            });
          }
        }
      } catch (imgErr) {
        flags.push({
          code: 'CORRUPT_IMAGE_STREAM',
          severity: 'HIGH',
          message: `Computer vision pre-check could not decode image stream (${path.basename(filePath)}).`,
        });
      }
    }
  }

  const hasHigh = flags.some((f) => f.severity === 'HIGH');
  const hasMedium = flags.some((f) => f.severity === 'MEDIUM');
  const aiRiskLevel = hasHigh ? 'HIGH' : hasMedium ? 'MEDIUM' : 'LOW';
  const aiFlagged = flags.length > 0;

  const aiSummary = aiFlagged
    ? `AI Pre-check flagged ${flags.length} item(s) [Risk: ${aiRiskLevel}]. Human verifier confirmation required before approval.`
    : 'AI Format Pre-check passed basic structure, metadata, and visual clarity checks. Pending final human verification.';

  return {
    aiFlagged,
    aiRiskLevel,
    aiFlags: flags,
    aiSummary,
  };
}

module.exports = {
  runAiDocumentPrecheck,
};
