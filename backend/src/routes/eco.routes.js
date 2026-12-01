const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { upload } = require('../config/upload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { recalculateEcoScore } = require('../services/scoreService');
const { logAudit, notifyAdmins, createNotification } = require('../services/auditService');

const router = express.Router();

function getCurrentWeekKey(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 1);
  const days = Math.floor((date - start) / (24 * 60 * 60 * 1000));
  const week = Math.ceil((days + start.getDay() + 1) / 7);
  return `${date.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

const utilitySchema = z.object({
  pgId: z.string().min(1),
  recordType: z.enum(['WATER_BILL', 'ELECTRICITY_BILL', 'ECO_WALKTHROUGH_VIDEO']),
  billingMonth: z.string().min(4).max(20),
  providerName: z.string().min(2).max(100),
  amountInr: z.coerce.number().int().min(0).optional(),
  unitsConsumed: z.coerce.number().int().min(0).optional(),
});

const pollSchema = z.object({
  pgId: z.string().min(1),
  cleanlinessScore: z.number().int().min(1).max(5),
  waterQualityScore: z.number().int().min(1).max(5),
  kitchenHygieneScore: z.number().int().min(1).max(5),
  wasteDisposalScore: z.number().int().min(1).max(5),
  overallClean: z.boolean(),
  comment: z.string().max(400).optional(),
});

// Get Eco-Health summary, utility records & weekly hygiene polls for a PG
router.get('/pg/:pgId', async (req, res, next) => {
  try {
    const [pg, utilities, polls] = await Promise.all([
      prisma.pgListing.findUnique({
        where: { id: req.params.pgId },
        select: { id: true, name: true, ecoScore: true, ecoBadgeEligible: true },
      }),
      prisma.utilityRecord.findMany({
        where: { pgId: req.params.pgId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.hygienePoll.findMany({
        where: { pgId: req.params.pgId },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { student: { select: { id: true, name: true } } },
      }),
    ]);

    if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

    const currentWeekKey = getCurrentWeekKey();
    const totalResponses = polls.length;
    const cleanCount = polls.filter((p) => p.overallClean).length;

    res.json({
      pg,
      currentWeekKey,
      utilities,
      polls,
      pollSummary: {
        totalResponses,
        cleanCount,
        cleanPercentage: totalResponses > 0 ? Math.round((cleanCount / totalResponses) * 100) : 0,
      },
      mcdDisclaimer:
        'Rebate eligibility requires official MCD approval; PROTÉGÉ tracks verified utility bills, video walkthroughs, and student hygiene polls.',
    });
  } catch (err) {
    next(err);
  }
});

// Landlord uploads Water bill, Electricity bill, or Eco-compliance walkthrough video
router.post(
  '/utilities',
  requireAuth,
  requireRole('LANDLORD', 'ADMIN'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please attach the utility bill or walkthrough video file.' });
      }
      const data = utilitySchema.parse(req.body);
      const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
      if (!pg) return res.status(404).json({ error: 'PG listing not found.' });
      if (req.user.role !== 'ADMIN' && pg.landlordId !== req.user.id) {
        return res.status(403).json({ error: 'You can only upload sustainability records for your own PG.' });
      }

      const record = await prisma.utilityRecord.create({
        data: {
          pgId: pg.id,
          submittedById: req.user.id,
          recordType: data.recordType,
          billingMonth: data.billingMonth,
          providerName: data.providerName,
          amountInr: data.amountInr ?? null,
          unitsConsumed: data.unitsConsumed ?? null,
          fileUrl: `/uploads/${req.file.filename}`,
          originalFileName: req.file.originalname,
          mimeType: req.file.mimetype,
          status: 'PENDING',
        },
      });

      await notifyAdmins({
        title: 'Sustainability Record Submitted',
        message: `${pg.name} uploaded ${data.recordType} (${data.billingMonth}) for verification.`,
        type: 'ECO',
        relatedEntityType: 'UtilityRecord',
        relatedEntityId: record.id,
      });

      await logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'UTILITY_RECORD_SUBMITTED',
        entityType: 'UtilityRecord',
        entityId: record.id,
        summary: `Submitted ${data.recordType} (${data.providerName}, ${data.billingMonth}) for ${pg.name}.`,
      });

      res.status(201).json({ record });
    } catch (err) {
      next(err);
    }
  }
);

// Admin verifies or rejects utility record / walkthrough video
router.post('/utilities/:id/verify', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { status, verifierNotes } = z
      .object({
        status: z.enum(['VERIFIED', 'REJECTED']),
        verifierNotes: z.string().min(2).max(500),
      })
      .parse(req.body);

    const record = await prisma.utilityRecord.update({
      where: { id: req.params.id },
      data: { status, verifierNotes },
      include: { pg: true },
    });

    const ecoSummary = await recalculateEcoScore(record.pgId);

    await createNotification({
      userId: record.pg.landlordId,
      title: `Eco Record ${status}`,
      message: `${record.recordType} (${record.billingMonth}) for ${record.pg.name} marked ${status}. Eco Score: ${ecoSummary.ecoScore}/100.`,
      type: 'ECO',
      relatedEntityType: 'UtilityRecord',
      relatedEntityId: record.id,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `UTILITY_RECORD_${status}`,
      entityType: 'UtilityRecord',
      entityId: record.id,
      summary: `Admin marked ${record.recordType} for ${record.pg.name} as ${status}. Eco score: ${ecoSummary.ecoScore}/100.`,
    });

    res.json({ record, ecoSummary });
  } catch (err) {
    next(err);
  }
});

// Student submits weekly hygiene poll (once per week per PG)
router.post('/polls', requireAuth, requireRole('STUDENT'), async (req, res, next) => {
  try {
    const data = pollSchema.parse(req.body);
    const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
    if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

    const weekKey = getCurrentWeekKey();
    const existing = await prisma.hygienePoll.findUnique({
      where: { pgId_studentId_weekKey: { pgId: data.pgId, studentId: req.user.id, weekKey } },
    });
    if (existing) {
      return res.status(409).json({
        error: `You have already submitted this week's (${weekKey}) hygiene poll for ${pg.name}.`,
      });
    }

    const poll = await prisma.hygienePoll.create({
      data: {
        pgId: data.pgId,
        studentId: req.user.id,
        weekKey,
        cleanlinessScore: data.cleanlinessScore,
        waterQualityScore: data.waterQualityScore,
        kitchenHygieneScore: data.kitchenHygieneScore,
        wasteDisposalScore: data.wasteDisposalScore,
        overallClean: data.overallClean,
        comment: data.comment || null,
      },
    });

    const ecoSummary = await recalculateEcoScore(data.pgId);

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'HYGIENE_POLL_SUBMITTED',
      entityType: 'HygienePoll',
      entityId: poll.id,
      summary: `Student voted in ${weekKey} hygiene poll for ${pg.name} (overallClean=${data.overallClean}). Eco Score: ${ecoSummary.ecoScore}/100.`,
    });

    res.status(201).json({ poll, ecoSummary });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
