const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { upload } = require('../config/upload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit, createNotification, notifyAdmins } = require('../services/auditService');

const router = express.Router();

const createComplaintSchema = z.object({
  pgId: z.string().min(1),
  category: z.enum([
    'FIRE_HAZARD',
    'STRUCTURAL_CRACK',
    'ILLEGAL_BASEMENT_WORK',
    'DEPOSIT_DISPUTE',
    'HYGIENE_SANITATION',
    'HARASSMENT_RETALIATION',
    'UTILITY_FAILURE',
    'OTHER',
  ]),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  title: z.string().min(4).max(160),
  description: z.string().min(10).max(2000),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    let where = {};
    if (req.user.role === 'STUDENT') {
      where = { reportedById: req.user.id };
    } else if (req.user.role === 'LANDLORD') {
      where = { pg: { landlordId: req.user.id } };
    }

    if (req.query.pgId) {
      where = { ...where, pgId: String(req.query.pgId) };
    }
    if (req.query.status && req.query.status !== 'ALL') {
      where = { ...where, status: String(req.query.status) };
    }

    const complaints = await prisma.complaint.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        pg: { select: { id: true, name: true, area: true, landlordId: true } },
        reportedBy: { select: { id: true, name: true, email: true } },
      },
    });

    res.json({ complaints });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, upload.single('evidence'), async (req, res, next) => {
  try {
    const data = createComplaintSchema.parse(req.body);
    const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
    if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

    const complaint = await prisma.complaint.create({
      data: {
        pgId: pg.id,
        reportedById: req.user.id,
        category: data.category,
        severity: data.severity,
        title: data.title,
        description: data.description,
        evidenceUrl: req.file ? `/uploads/${req.file.filename}` : null,
        status: 'OPEN',
      },
      include: {
        pg: { select: { id: true, name: true, area: true } },
      },
    });

    await createNotification({
      userId: pg.landlordId,
      title: `New ${data.severity} Complaint Logged`,
      message: `Issue reported at ${pg.name}: "${data.title}" (${data.category}).`,
      type: 'COMPLAINT',
      relatedEntityType: 'Complaint',
      relatedEntityId: complaint.id,
    });

    await notifyAdmins({
      title: `${data.severity} Safety/Housing Complaint`,
      message: `${pg.name} (${pg.area}): "${data.title}"`,
      type: 'COMPLAINT',
      relatedEntityType: 'Complaint',
      relatedEntityId: complaint.id,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'COMPLAINT_CREATED',
      entityType: 'Complaint',
      entityId: complaint.id,
      summary: `Logged ${data.severity} complaint "${data.title}" for ${pg.name}`,
    });

    res.status(201).json({ complaint });
  } catch (err) {
    next(err);
  }
});

// Landlord responds to a complaint on their PG
router.post('/:id/respond', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res, next) => {
  try {
    const { landlordResponse, status } = z
      .object({
        landlordResponse: z.string().min(4).max(1500),
        status: z.enum(['ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED']).default('IN_PROGRESS'),
      })
      .parse(req.body);

    const existing = await prisma.complaint.findUnique({
      where: { id: req.params.id },
      include: { pg: true },
    });
    if (!existing) return res.status(404).json({ error: 'Complaint not found.' });

    if (req.user.role !== 'ADMIN' && existing.pg.landlordId !== req.user.id) {
      return res.status(403).json({ error: 'You can only respond to complaints for your own PGs.' });
    }

    const updated = await prisma.complaint.update({
      where: { id: existing.id },
      data: {
        landlordResponse,
        status,
        ...(status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
      },
    });

    await createNotification({
      userId: existing.reportedById,
      title: 'Landlord Responded to Complaint',
      message: `Response on "${existing.title}": ${landlordResponse}`,
      type: 'COMPLAINT',
      relatedEntityType: 'Complaint',
      relatedEntityId: existing.id,
    });

    res.json({ complaint: updated });
  } catch (err) {
    next(err);
  }
});

// Admin updates / escalates / resolves complaint
router.post('/:id/admin-action', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = z
      .object({
        status: z.enum(['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED']),
        adminNotes: z.string().min(3).max(1500),
        escalatedTo: z.string().optional(),
      })
      .parse(req.body);

    const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Complaint not found.' });

    const updated = await prisma.complaint.update({
      where: { id: existing.id },
      data: {
        status: data.status,
        adminNotes: data.adminNotes,
        escalatedTo: data.escalatedTo || existing.escalatedTo,
        ...(data.status === 'RESOLVED' || data.status === 'CLOSED' ? { resolvedAt: new Date() } : {}),
      },
    });

    await createNotification({
      userId: existing.reportedById,
      title: `Complaint ${data.status}`,
      message: `Admin update on "${existing.title}": ${data.adminNotes}`,
      type: 'COMPLAINT',
      relatedEntityType: 'Complaint',
      relatedEntityId: existing.id,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `COMPLAINT_${data.status}`,
      entityType: 'Complaint',
      entityId: existing.id,
      summary: `Admin updated complaint "${existing.title}" to ${data.status}.`,
    });

    res.json({ complaint: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
