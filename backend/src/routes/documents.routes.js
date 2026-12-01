const express = require('express');
const path = require('path');
const fs = require('fs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { upload, uploadDir } = require('../config/upload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { runAiDocumentPrecheck } = require('../services/aiDocumentChecker');
const { recalculateSafetyScore } = require('../services/scoreService');
const { logAudit, createNotification, notifyAdmins } = require('../services/auditService');

const router = express.Router();

const docUploadSchema = z.object({
  pgId: z.string().min(1),
  docType: z.enum([
    'FIRE_NOC',
    'STRUCTURAL_STABILITY',
    'SANCTIONED_BUILDING_PLAN',
    'ELECTRICITY_CONNECTION',
    'WATER_SUPPLY_DOC',
    'OTHER',
  ]),
  title: z.string().min(2).max(160),
  issuerName: z.string().optional(),
  referenceNumber: z.string().optional(),
  issuedAt: z.string().optional(),
  expiresAt: z.string().optional(),
});

const verifyActionSchema = z.object({
  decision: z.enum(['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED']),
  notes: z.string().min(3).max(1000),
  expiresAt: z.string().optional(),
});

// Get documents for a PG
router.get('/pg/:pgId', requireAuth, async (req, res, next) => {
  try {
    const docs = await prisma.safetyDocument.findMany({
      where: { pgId: req.params.pgId },
      orderBy: { updatedAt: 'desc' },
      include: {
        uploadedBy: { select: { id: true, name: true } },
        verifier: { select: { id: true, name: true } },
        verificationRecords: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { id: true, name: true, role: true } } },
        },
      },
    });
    res.json({ documents: docs });
  } catch (err) {
    next(err);
  }
});

// Upload safety document (Landlord or Admin) + trigger AI pre-check
router.post(
  '/upload',
  requireAuth,
  requireRole('LANDLORD', 'ADMIN'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please attach a document file (PDF or image).' });
      }

      const data = docUploadSchema.parse(req.body);
      const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
      if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

      if (req.user.role !== 'ADMIN' && pg.landlordId !== req.user.id) {
        return res.status(403).json({ error: 'You can only upload documents for your own PG.' });
      }

      const filePath = path.join(uploadDir, req.file.filename);
      const fileUrl = `/uploads/${req.file.filename}`;

      const aiResult = await runAiDocumentPrecheck({
        filePath,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        docType: data.docType,
        issuerName: data.issuerName,
        referenceNumber: data.referenceNumber,
        issuedAt: data.issuedAt,
        expiresAt: data.expiresAt,
      });

      const doc = await prisma.safetyDocument.create({
        data: {
          pgId: pg.id,
          uploadedById: req.user.id,
          docType: data.docType,
          title: data.title,
          issuerName: data.issuerName || null,
          referenceNumber: data.referenceNumber || null,
          fileUrl,
          originalFileName: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSize: req.file.size,
          status: 'PENDING',
          aiFlagged: aiResult.aiFlagged,
          aiRiskLevel: aiResult.aiRiskLevel,
          aiFlagsJson: JSON.stringify(aiResult.aiFlags),
          aiSummary: aiResult.aiSummary,
          issuedAt: data.issuedAt ? new Date(data.issuedAt) : null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        },
      });

      await prisma.verificationRecord.create({
        data: {
          documentId: doc.id,
          pgId: pg.id,
          reviewerId: req.user.id,
          action: 'SUBMITTED',
          previousStatus: null,
          newStatus: 'PENDING',
          notes: `Document uploaded. ${aiResult.aiSummary}`,
          aiFlagsSnapshotJson: JSON.stringify(aiResult.aiFlags),
        },
      });

      await notifyAdmins({
        title: aiResult.aiFlagged
          ? `AI Flagged Document (${aiResult.aiRiskLevel} Risk)`
          : 'New Safety Document Pending Review',
        message: `${pg.name} uploaded "${data.title}" (${data.docType}). Human verification required.`,
        type: 'VERIFICATION',
        relatedEntityType: 'SafetyDocument',
        relatedEntityId: doc.id,
      });

      await logAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'SAFETY_DOCUMENT_UPLOADED',
        entityType: 'SafetyDocument',
        entityId: doc.id,
        summary: `Uploaded ${data.docType} for "${pg.name}". AI flagged=${aiResult.aiFlagged} (${aiResult.aiRiskLevel}).`,
        metadata: { aiFlags: aiResult.aiFlags },
      });

      res.status(201).json({ document: doc, aiPrecheck: aiResult });
    } catch (err) {
      next(err);
    }
  }
);

// Authorized document download/preview endpoint
router.get('/:id/download', requireAuth, async (req, res, next) => {
  try {
    const doc = await prisma.safetyDocument.findUnique({ where: { id: req.params.id } });
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const filename = path.basename(doc.fileUrl);
    const fullPath = path.join(uploadDir, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({
        error: 'Physical file is a seeded metadata sample or no longer on disk.',
        fileUrl: doc.fileUrl,
      });
    }
    res.download(fullPath, doc.originalFileName);
  } catch (err) {
    next(err);
  }
});

// Human Verifier / Admin review decision (NEVER auto-verified by AI)
router.post('/:id/verify', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = verifyActionSchema.parse(req.body);
    const doc = await prisma.safetyDocument.findUnique({
      where: { id: req.params.id },
      include: { pg: true },
    });
    if (!doc) return res.status(404).json({ error: 'Document not found.' });

    const previousStatus = doc.status;
    const updatedDoc = await prisma.safetyDocument.update({
      where: { id: doc.id },
      data: {
        status: data.decision,
        verifierId: req.user.id,
        verifierNotes: data.notes,
        ...(data.expiresAt ? { expiresAt: new Date(data.expiresAt) } : {}),
      },
    });

    const actionMap = {
      UNDER_REVIEW: 'UNDER_REVIEW',
      VERIFIED: 'APPROVED',
      REJECTED: 'REJECTED',
      RESUBMISSION_REQUIRED: 'RESUBMISSION_REQUESTED',
    };

    await prisma.verificationRecord.create({
      data: {
        documentId: doc.id,
        pgId: doc.pgId,
        reviewerId: req.user.id,
        action: actionMap[data.decision],
        previousStatus,
        newStatus: data.decision,
        notes: data.notes,
        aiFlagsSnapshotJson: doc.aiFlagsJson,
      },
    });

    const scoreBreakdown = await recalculateSafetyScore(doc.pgId);

    await createNotification({
      userId: doc.pg.landlordId,
      title: `Document ${data.decision.replace(/_/g, ' ')}`,
      message: `Your "${doc.title}" for ${doc.pg.name} was marked ${data.decision} by verifier ${req.user.name}. Notes: ${data.notes}`,
      type: 'VERIFICATION',
      relatedEntityType: 'SafetyDocument',
      relatedEntityId: doc.id,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `DOCUMENT_${actionMap[data.decision]}`,
      entityType: 'SafetyDocument',
      entityId: doc.id,
      summary: `Human verifier ${req.user.name} marked "${doc.title}" (${doc.pg.name}) as ${data.decision}. New Safety Score: ${scoreBreakdown.totalScore}/100.`,
      metadata: { previousStatus, newStatus: data.decision, notes: data.notes },
    });

    res.json({ document: updatedDoc, safetyScore: scoreBreakdown });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
