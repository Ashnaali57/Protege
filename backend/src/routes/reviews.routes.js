const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { upload } = require('../config/upload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { recalculateReviewStats } = require('../services/scoreService');
const { logAudit, notifyAdmins } = require('../services/auditService');

const router = express.Router();

const createReviewSchema = z.object({
  pgId: z.string().min(1),
  verificationMethod: z.enum(['INSTITUTIONAL_EMAIL', 'PAST_LEASE']),
  collegeEmailUsed: z.string().email().optional().or(z.literal('')),
  stayDurationText: z.string().min(2).max(80),
  overallRating: z.coerce.number().int().min(1).max(5),
  cleanlinessRating: z.coerce.number().int().min(1).max(5),
  safetyRating: z.coerce.number().int().min(1).max(5),
  landlordResponsivenessRating: z.coerce.number().int().min(1).max(5),
  comment: z.string().min(10).max(1500),
});

// Get verified reviews for a PG
router.get('/pg/:pgId', async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: {
        pgId: req.params.pgId,
        moderationStatus: 'VISIBLE',
        stayVerifiedStatus: 'VERIFIED',
      },
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, name: true } },
      },
    });
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

// Submit a verified review (Student only; institutional email OR past/current lease proof)
router.post(
  '/',
  requireAuth,
  requireRole('STUDENT'),
  upload.single('leaseProof'),
  async (req, res, next) => {
    try {
      const data = createReviewSchema.parse(req.body);

      const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
      if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

      const existing = await prisma.review.findUnique({
        where: { pgId_studentId: { pgId: data.pgId, studentId: req.user.id } },
      });
      if (existing) {
        return res
          .status(409)
          .json({ error: 'Duplicate review blocked: you have already submitted a review for this PG.' });
      }

      let stayVerifiedStatus = 'PENDING';
      let leaseProofUrl = null;
      let collegeEmailUsed = data.collegeEmailUsed || null;

      if (data.verificationMethod === 'INSTITUTIONAL_EMAIL') {
        const profile = await prisma.studentProfile.findUnique({
          where: { userId: req.user.id },
        });
        const emailToCheck = collegeEmailUsed || profile?.institutionalEmail || req.user.email;
        if (!/\.(edu|ac\.in|edu\.in)$/i.test(emailToCheck || '')) {
          return res.status(400).json({
            error:
              'Institutional email verification requires a valid .edu, .ac.in, or .edu.in college email address. Otherwise select Past Lease Proof.',
          });
        }
        collegeEmailUsed = emailToCheck;
        stayVerifiedStatus = 'VERIFIED';
      } else {
        // PAST_LEASE: check if student has an existing RentalAgreement for this PG or uploaded lease proof
        const existingAgreement = await prisma.rentalAgreement.findFirst({
          where: { pgId: data.pgId, studentId: req.user.id },
        });
        if (existingAgreement) {
          stayVerifiedStatus = 'VERIFIED';
        } else if (req.file) {
          leaseProofUrl = `/uploads/${req.file.filename}`;
          stayVerifiedStatus = 'PENDING'; // Human verifier confirms uploaded past lease proof
        } else {
          return res.status(400).json({
            error: 'Please upload a past lease document or have an active PROTÉGÉ lease record to verify your stay.',
          });
        }
      }

      const review = await prisma.review.create({
        data: {
          pgId: data.pgId,
          studentId: req.user.id,
          verificationMethod: data.verificationMethod,
          collegeEmailUsed,
          leaseProofUrl,
          stayDurationText: data.stayDurationText,
          stayVerifiedStatus,
          overallRating: data.overallRating,
          cleanlinessRating: data.cleanlinessRating,
          safetyRating: data.safetyRating,
          landlordResponsivenessRating: data.landlordResponsivenessRating,
          comment: data.comment.trim(),
        },
        include: {
          student: { select: { id: true, name: true } },
        },
      });

      await recalculateReviewStats(data.pgId);

      if (stayVerifiedStatus === 'PENDING') {
        await notifyAdmins({
          title: 'Stay Proof Pending for Review',
          message: `${req.user.name} submitted a lease-verified review for ${pg.name}. Please confirm stay proof.`,
          type: 'REVIEW',
          relatedEntityType: 'Review',
          relatedEntityId: review.id,
        });
      }

      await logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'REVIEW_SUBMITTED',
        entityType: 'Review',
        entityId: review.id,
        summary: `Student submitted ${data.verificationMethod} review for ${pg.name} (status=${stayVerifiedStatus}).`,
      });

      res.status(201).json({ review });
    } catch (err) {
      next(err);
    }
  }
);

// Report an inappropriate or suspicious review
router.post('/:id/report', requireAuth, async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(4).max(300) }).parse(req.body);
    const review = await prisma.review.findUnique({ where: { id: req.params.id } });
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const updated = await prisma.review.update({
      where: { id: review.id },
      data: {
        isFlagged: true,
        flagCount: { increment: 1 },
        flagReason: reason,
      },
    });

    await notifyAdmins({
      title: 'Review Flagged for Moderation',
      message: `Review ${review.id} was reported: "${reason}".`,
      type: 'REVIEW',
      relatedEntityType: 'Review',
      relatedEntityId: review.id,
    });

    res.json({ review: updated });
  } catch (err) {
    next(err);
  }
});

// Admin moderation & stay verification
router.post('/:id/moderate', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = z
      .object({
        stayVerifiedStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
        moderationStatus: z.enum(['VISIBLE', 'HIDDEN', 'REMOVED']).optional(),
      })
      .parse(req.body);

    const updated = await prisma.review.update({
      where: { id: req.params.id },
      data: {
        ...(data.stayVerifiedStatus ? { stayVerifiedStatus: data.stayVerifiedStatus } : {}),
        ...(data.moderationStatus ? { moderationStatus: data.moderationStatus } : {}),
        ...(data.moderationStatus === 'VISIBLE' ? { isFlagged: false } : {}),
      },
    });

    await recalculateReviewStats(updated.pgId);

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'REVIEW_MODERATED',
      entityType: 'Review',
      entityId: updated.id,
      summary: `Admin moderated review ${updated.id}: stay=${updated.stayVerifiedStatus}, visibility=${updated.moderationStatus}`,
    });

    res.json({ review: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
