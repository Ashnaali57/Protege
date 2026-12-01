const express = require('express');
const prisma = require('../config/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Admin Dashboard Summary + Queues (strictly enforced ADMIN role)
router.get('/dashboard', requireAuth, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    const [
      totalStudents,
      totalLandlords,
      totalPGs,
      verifiedPGs,
      pendingDocuments,
      flaggedDocuments,
      activeComplaints,
      depositReleaseRequests,
      emergencyAlerts,
      pendingUtilities,
      flaggedReviews,
      pendingReviewProofs,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.user.count({ where: { role: 'LANDLORD' } }),
      prisma.pgListing.count(),
      prisma.pgListing.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.safetyDocument.findMany({
        where: { status: { in: ['PENDING', 'UNDER_REVIEW', 'RESUBMISSION_REQUIRED'] } },
        orderBy: { createdAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true, area: true } },
          uploadedBy: { select: { id: true, name: true } },
        },
      }),
      prisma.safetyDocument.findMany({
        where: { aiFlagged: true },
        orderBy: { updatedAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true, area: true } },
        },
      }),
      prisma.complaint.findMany({
        where: { status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'ESCALATED'] } },
        orderBy: { createdAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true, area: true } },
          reportedBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.deposit.findMany({
        where: { status: { in: ['RELEASE_REQUESTED', 'PARTIALLY_APPROVED', 'DISPUTED'] } },
        orderBy: { updatedAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true, area: true } },
          student: { select: { id: true, name: true, email: true } },
          landlord: { select: { id: true, name: true, email: true } },
          approvals: true,
        },
      }),
      prisma.emergencyAlert.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          user: { select: { id: true, name: true, phone: true } },
          pg: { select: { id: true, name: true, area: true } },
        },
      }),
      prisma.utilityRecord.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true, area: true } },
        },
      }),
      prisma.review.findMany({
        where: { isFlagged: true },
        orderBy: { updatedAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true } },
          student: { select: { id: true, name: true } },
        },
      }),
      prisma.review.findMany({
        where: { stayVerifiedStatus: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: {
          pg: { select: { id: true, name: true } },
          student: { select: { id: true, name: true } },
        },
      }),
    ]);

    res.json({
      stats: {
        totalStudents,
        totalLandlords,
        totalPGs,
        verifiedPGs,
        unverifiedPGs: totalPGs - verifiedPGs,
        pendingDocumentsCount: pendingDocuments.length,
        flaggedDocumentsCount: flaggedDocuments.length,
        activeComplaintsCount: activeComplaints.length,
        depositRequestsCount: depositReleaseRequests.length,
        emergencyAlertsCount: emergencyAlerts.length,
        pendingUtilitiesCount: pendingUtilities.length,
      },
      queues: {
        pendingDocuments,
        flaggedDocuments,
        activeComplaints,
        depositReleaseRequests,
        emergencyAlerts,
        pendingUtilities,
        flaggedReviews,
        pendingReviewProofs,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Audit logs (Admin only, or filtered by entity)
router.get('/audit-logs', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { entityType, search, limit = 100 } = req.query;
    const where = {};
    if (entityType && entityType !== 'ALL') {
      where.entityType = String(entityType);
    }
    if (search) {
      where.OR = [
        { summary: { contains: String(search) } },
        { action: { contains: String(search) } },
      ];
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Number(limit) || 100),
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
