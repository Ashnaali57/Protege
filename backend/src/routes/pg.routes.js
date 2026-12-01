const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth, requireRole, optionalAuth } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');
const { recalculateSafetyScore } = require('../services/scoreService');

const router = express.Router();

const pgSchema = z.object({
  name: z.string().min(2).max(150),
  area: z.string().min(2).max(100),
  address: z.string().min(5).max(300),
  landmark: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  genderPolicy: z.enum(['BOYS', 'GIRLS', 'CO_ED']).default('CO_ED'),
  description: z.string().min(10).max(2000),
  monthlyRentMin: z.number().int().min(1000).max(200000),
  monthlyRentMax: z.number().int().min(1000).max(200000),
  securityDeposit: z.number().int().min(0).max(500000),
  noticePeriodDays: z.number().int().min(0).max(180).default(30),
  leaseTermMonths: z.number().int().min(1).max(36).default(6),
  depositRefundConditions: z
    .string()
    .min(10)
    .default(
      'Full refund within 7 days of move-out after room inspection and return of keys. Only documented damage beyond normal wear may be deducted.'
    ),
  mealsIncluded: z.boolean().default(true),
  hasBasement: z.boolean().default(false),
  emergencyExitCount: z.number().int().min(0).max(10).default(1),
  curfewPolicy: z.string().default('No strict curfew'),
  photoUrl: z.string().optional(),
});

const roomSchema = z.object({
  roomNumber: z.string().min(1).max(30),
  sharingType: z.enum(['SINGLE', 'DOUBLE', 'TRIPLE']),
  monthlyRent: z.number().int().min(1000),
  securityDeposit: z.number().int().min(0),
  totalBeds: z.number().int().min(1).max(6).default(2),
  availableBeds: z.number().int().min(0).max(6).default(1),
  floorNumber: z.number().int().min(-1).max(10).default(1),
  hasWindow: z.boolean().default(true),
  hasVentilation: z.boolean().default(true),
  amenities: z.array(z.string()).default([]),
});

// Public / Student PG discovery with filtering and sorting
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const {
      search,
      area,
      gender,
      maxRent,
      minSafetyScore,
      verifiedOnly,
      ecoBadgeOnly,
      sortBy = 'safety',
      landlordId,
      ids,
    } = req.query;

    const where = {};

    if (ids) {
      where.id = { in: String(ids).split(',').map((s) => s.trim()).filter(Boolean) };
    }
    if (landlordId) {
      where.landlordId = String(landlordId);
    }
    if (area && area !== 'ALL') {
      where.area = { contains: String(area) };
    }
    if (gender && gender !== 'ALL') {
      where.genderPolicy = String(gender);
    }
    if (maxRent) {
      where.monthlyRentMin = { lte: Number(maxRent) };
    }
    if (minSafetyScore) {
      where.safetyScore = { gte: Number(minSafetyScore) };
    }
    if (verifiedOnly === 'true') {
      where.verificationStatus = 'VERIFIED';
    }
    if (ecoBadgeOnly === 'true') {
      where.ecoBadgeEligible = true;
    }
    if (search) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q } },
        { area: { contains: q } },
        { address: { contains: q } },
        { landmark: { contains: q } },
      ];
    }

    let orderBy = [{ safetyScore: 'desc' }, { averageRating: 'desc' }];
    if (sortBy === 'rent_asc') orderBy = [{ monthlyRentMin: 'asc' }];
    if (sortBy === 'rent_desc') orderBy = [{ monthlyRentMin: 'desc' }];
    if (sortBy === 'rating') orderBy = [{ averageRating: 'desc' }];
    if (sortBy === 'eco') orderBy = [{ ecoScore: 'desc' }];
    if (sortBy === 'newest') orderBy = [{ createdAt: 'desc' }];

    const pgs = await prisma.pgListing.findMany({
      where,
      orderBy,
      include: {
        landlord: { select: { id: true, name: true, phone: true } },
        rooms: true,
        safetyScoreRecord: true,
        safetyDocuments: {
          select: { id: true, docType: true, status: true, expiresAt: true, aiFlagged: true },
        },
        _count: {
          select: { reviews: true, complaints: true, hygienePolls: true },
        },
      },
    });

    res.json({ listings: pgs });
  } catch (err) {
    next(err);
  }
});

// Landlord's own PGs
router.get('/mine/list', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { landlordId: req.user.id };
    const pgs = await prisma.pgListing.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        rooms: true,
        safetyDocuments: true,
        safetyScoreRecord: true,
        utilityRecords: true,
        _count: {
          select: { agreements: true, complaints: true, reviews: true },
        },
      },
    });
    res.json({ listings: pgs });
  } catch (err) {
    next(err);
  }
});

// Single PG full detail
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const pg = await prisma.pgListing.findUnique({
      where: { id: req.params.id },
      include: {
        landlord: {
          select: { id: true, name: true, email: true, phone: true, landlordProfile: true },
        },
        rooms: { orderBy: { monthlyRent: 'asc' } },
        safetyDocuments: {
          orderBy: { updatedAt: 'desc' },
          include: {
            verifier: { select: { id: true, name: true } },
          },
        },
        safetyScoreRecord: true,
        reviews: {
          where: { moderationStatus: 'VISIBLE', stayVerifiedStatus: 'VERIFIED' },
          orderBy: { createdAt: 'desc' },
          include: { student: { select: { id: true, name: true } } },
        },
        utilityRecords: { orderBy: { createdAt: 'desc' } },
        hygienePolls: { orderBy: { createdAt: 'desc' }, take: 20 },
        verificationRecords: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { reviewer: { select: { id: true, name: true, role: true } } },
        },
      },
    });

    if (!pg) {
      return res.status(404).json({ error: 'PG listing not found.' });
    }

    const totalPolls = pg.hygienePolls.length;
    const cleanPolls = pg.hygienePolls.filter((p) => p.overallClean).length;
    const hygieneStats = {
      totalResponses: totalPolls,
      cleanPercentage: totalPolls > 0 ? Math.round((cleanPolls / totalPolls) * 100) : 0,
      avgCleanliness:
        totalPolls > 0
          ? Number((pg.hygienePolls.reduce((s, p) => s + p.cleanlinessScore, 0) / totalPolls).toFixed(1))
          : 0,
    };

    res.json({ listing: pg, hygieneStats });
  } catch (err) {
    next(err);
  }
});

// Create PG listing (Landlord or Admin)
router.post('/', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res, next) => {
  try {
    const data = pgSchema.parse(req.body);
    if (data.monthlyRentMax < data.monthlyRentMin) {
      return res.status(400).json({ error: 'Maximum rent cannot be less than minimum rent.' });
    }

    const pg = await prisma.pgListing.create({
      data: {
        ...data,
        landlordId: req.user.id,
        verificationStatus: 'UNVERIFIED',
        safetyScore: 0,
      },
    });

    await recalculateSafetyScore(pg.id);

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'PG_LISTING_CREATED',
      entityType: 'PgListing',
      entityId: pg.id,
      summary: `Created PG listing "${pg.name}" in ${pg.area} (initially UNVERIFIED until human document checks)`,
    });

    const created = await prisma.pgListing.findUnique({
      where: { id: pg.id },
      include: { safetyScoreRecord: true, rooms: true },
    });

    res.status(201).json({ listing: created });
  } catch (err) {
    next(err);
  }
});

// Update PG listing (Owner Landlord or Admin)
router.put('/:id', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res, next) => {
  try {
    const existing = await prisma.pgListing.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'PG listing not found.' });
    if (req.user.role !== 'ADMIN' && existing.landlordId !== req.user.id) {
      return res.status(403).json({ error: 'You can only modify your own PG listings.' });
    }

    const data = pgSchema.partial().parse(req.body);
    const updated = await prisma.pgListing.update({
      where: { id: existing.id },
      data,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'PG_LISTING_UPDATED',
      entityType: 'PgListing',
      entityId: existing.id,
      summary: `Updated PG listing "${updated.name}"`,
    });

    res.json({ listing: updated });
  } catch (err) {
    next(err);
  }
});

// Add room to PG
router.post('/:id/rooms', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res, next) => {
  try {
    const pg = await prisma.pgListing.findUnique({ where: { id: req.params.id } });
    if (!pg) return res.status(404).json({ error: 'PG listing not found.' });
    if (req.user.role !== 'ADMIN' && pg.landlordId !== req.user.id) {
      return res.status(403).json({ error: 'You can only manage rooms for your own PGs.' });
    }

    const data = roomSchema.parse(req.body);
    const room = await prisma.pgRoom.create({
      data: {
        pgId: pg.id,
        roomNumber: data.roomNumber,
        sharingType: data.sharingType,
        monthlyRent: data.monthlyRent,
        securityDeposit: data.securityDeposit,
        totalBeds: data.totalBeds,
        availableBeds: data.availableBeds,
        floorNumber: data.floorNumber,
        hasWindow: data.hasWindow,
        hasVentilation: data.hasVentilation,
        amenitiesJson: JSON.stringify(data.amenities),
      },
    });

    res.status(201).json({ room });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
