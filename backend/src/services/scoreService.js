const prisma = require('../config/prisma');

const WEIGHTS = {
  FIRE_NOC: 30,
  STRUCTURAL_STABILITY: 25,
  SANCTIONED_BUILDING_PLAN: 15,
  ELECTRICITY_CONNECTION: 15,
  WATER_SUPPLY_DOC: 15,
};

function isUnexpired(doc, now = new Date()) {
  if (!doc || doc.status !== 'VERIFIED') return false;
  if (!doc.expiresAt) return true;
  return new Date(doc.expiresAt) > now;
}

/**
 * Transparent, explainable Safety Compliance Score calculation.
 * Never marks an unverified PG as officially safe.
 */
async function recalculateSafetyScore(pgId) {
  const docs = await prisma.safetyDocument.findMany({
    where: { pgId },
    orderBy: { updatedAt: 'desc' },
  });

  const now = new Date();
  // Expire any verified documents whose expiry has passed
  for (const doc of docs) {
    if (doc.status === 'VERIFIED' && doc.expiresAt && new Date(doc.expiresAt) <= now) {
      await prisma.safetyDocument.update({
        where: { id: doc.id },
        data: { status: 'EXPIRED' },
      });
      doc.status = 'EXPIRED';
    }
  }

  const verifiedTypes = new Set();
  for (const doc of docs) {
    if (isUnexpired(doc, now)) {
      verifiedTypes.add(doc.docType);
    }
  }

  const fireNocPoints = verifiedTypes.has('FIRE_NOC') ? WEIGHTS.FIRE_NOC : 0;
  const structuralPoints = verifiedTypes.has('STRUCTURAL_STABILITY') ? WEIGHTS.STRUCTURAL_STABILITY : 0;
  const buildingPlanPoints = verifiedTypes.has('SANCTIONED_BUILDING_PLAN')
    ? WEIGHTS.SANCTIONED_BUILDING_PLAN
    : 0;
  const electricityPoints = verifiedTypes.has('ELECTRICITY_CONNECTION')
    ? WEIGHTS.ELECTRICITY_CONNECTION
    : 0;
  const waterPoints = verifiedTypes.has('WATER_SUPPLY_DOC') ? WEIGHTS.WATER_SUPPLY_DOC : 0;

  const totalScore =
    fireNocPoints + structuralPoints + buildingPlanPoints + electricityPoints + waterPoints;

  // Core requirement to be marked officially safe:
  // Fire NOC + Structural Stability + (Electricity or Water) all human-verified and unexpired, score >= 70
  const hasCoreDocs =
    fireNocPoints > 0 &&
    structuralPoints > 0 &&
    (electricityPoints > 0 || waterPoints > 0);
  const isOfficiallySafe = hasCoreDocs && totalScore >= 70;

  let verificationStatus = 'UNVERIFIED';
  if (isOfficiallySafe) {
    verificationStatus = 'VERIFIED';
  } else if (totalScore > 0 || docs.some((d) => ['PENDING', 'UNDER_REVIEW'].includes(d.status))) {
    verificationStatus = docs.some((d) => d.status === 'VERIFIED')
      ? 'PARTIALLY_VERIFIED'
      : 'UNVERIFIED';
  }

  const breakdown = {
    criteria: [
      { key: 'FIRE_NOC', label: 'Delhi Fire Services (DFS) NOC', max: 30, earned: fireNocPoints, verified: fireNocPoints > 0 },
      { key: 'STRUCTURAL_STABILITY', label: 'Structural Stability Certificate', max: 25, earned: structuralPoints, verified: structuralPoints > 0 },
      { key: 'SANCTIONED_BUILDING_PLAN', label: 'MCD/DDA Sanctioned Building Plan', max: 15, earned: buildingPlanPoints, verified: buildingPlanPoints > 0 },
      { key: 'ELECTRICITY_CONNECTION', label: 'Electricity Safety & BSES/TPDDL Proof', max: 15, earned: electricityPoints, verified: electricityPoints > 0 },
      { key: 'WATER_SUPPLY_DOC', label: 'Delhi Jal Board Water Documentation', max: 15, earned: waterPoints, verified: waterPoints > 0 },
    ],
    totalScore,
    isOfficiallySafe,
    policyNote:
      'Officially Safe status requires human verification of DFS Fire NOC, Structural Stability Certificate, and utility compliance (score >= 70/100).',
  };

  await prisma.safetyScore.upsert({
    where: { pgId },
    create: {
      pgId,
      totalScore,
      fireNocPoints,
      structuralPoints,
      buildingPlanPoints,
      electricityPoints,
      waterPoints,
      isOfficiallySafe,
      breakdownJson: JSON.stringify(breakdown),
      calculatedAt: now,
    },
    update: {
      totalScore,
      fireNocPoints,
      structuralPoints,
      buildingPlanPoints,
      electricityPoints,
      waterPoints,
      isOfficiallySafe,
      breakdownJson: JSON.stringify(breakdown),
      calculatedAt: now,
    },
  });

  await prisma.pgListing.update({
    where: { id: pgId },
    data: {
      safetyScore: totalScore,
      verificationStatus,
      lastVerifiedAt: isOfficiallySafe ? now : null,
    },
  });

  return breakdown;
}

/**
 * Eco-Health & Sustainability Score calculation (0-100):
 * - Verified DJB Water Bill (25 pts)
 * - Verified Electricity Bill (25 pts)
 * - Verified Eco-compliance Walkthrough Video (25 pts)
 * - Student Weekly Hygiene Poll rating (25 pts)
 */
async function recalculateEcoScore(pgId) {
  const [utilities, polls] = await Promise.all([
    prisma.utilityRecord.findMany({ where: { pgId } }),
    prisma.hygienePoll.findMany({
      where: { pgId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  const hasWater = utilities.some((u) => u.recordType === 'WATER_BILL' && u.status === 'VERIFIED');
  const hasElec = utilities.some((u) => u.recordType === 'ELECTRICITY_BILL' && u.status === 'VERIFIED');
  const hasVideo = utilities.some(
    (u) => u.recordType === 'ECO_WALKTHROUGH_VIDEO' && u.status === 'VERIFIED'
  );

  let hygienePoints = 0;
  let cleanRatio = 0;
  if (polls.length > 0) {
    const cleanCount = polls.filter((p) => p.overallClean).length;
    cleanRatio = cleanCount / polls.length;
    hygienePoints = Math.round(cleanRatio * 25);
  }

  const ecoScore =
    (hasWater ? 25 : 0) + (hasElec ? 25 : 0) + (hasVideo ? 25 : 0) + hygienePoints;
  const ecoBadgeEligible = hasWater && hasElec && hasVideo && ecoScore >= 75;

  await prisma.pgListing.update({
    where: { id: pgId },
    data: {
      ecoScore,
      ecoBadgeEligible,
    },
  });

  return {
    ecoScore,
    ecoBadgeEligible,
    hasWater,
    hasElec,
    hasVideo,
    hygienePoints,
    cleanPercentage: Math.round(cleanRatio * 100),
    pollCount: polls.length,
    mcdDisclaimer:
      'Eco-Health compliance indicates verified utilities and student hygiene polls. Official MCD property tax rebates require separate Municipal Corporation of Delhi approval.',
  };
}

async function recalculateReviewStats(pgId) {
  const reviews = await prisma.review.findMany({
    where: {
      pgId,
      moderationStatus: 'VISIBLE',
      stayVerifiedStatus: 'VERIFIED',
    },
  });

  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (reviews.reduce((sum, r) => sum + r.overallRating, 0) / reviewCount).toFixed(1)
        )
      : 0;

  await prisma.pgListing.update({
    where: { id: pgId },
    data: {
      averageRating,
      reviewCount,
    },
  });

  return { averageRating, reviewCount };
}

module.exports = {
  recalculateSafetyScore,
  recalculateEcoScore,
  recalculateReviewStats,
};
