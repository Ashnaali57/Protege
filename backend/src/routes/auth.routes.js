const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth, JWT_SECRET } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().min(8).max(20).optional(),
  role: z.enum(['STUDENT', 'LANDLORD']).default('STUDENT'),
  collegeName: z.string().optional(),
  institutionalEmail: z.string().email().optional().or(z.literal('')),
  course: z.string().optional(),
  hometown: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  address: z.string().optional(),
  governmentIdType: z.string().optional(),
  governmentIdRef: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function signToken(user) {
  return jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function isInstitutionalEmail(email) {
  if (!email) return false;
  return /\.(edu|ac\.in|edu\.in)$/i.test(email.trim());
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        name: data.name.trim(),
        email: normalizedEmail,
        passwordHash,
        phone: data.phone || null,
        role: data.role,
        ...(data.role === 'STUDENT'
          ? {
              studentProfile: {
                create: {
                  collegeName: data.collegeName || null,
                  institutionalEmail: data.institutionalEmail || (isInstitutionalEmail(normalizedEmail) ? normalizedEmail : null),
                  institutionalEmailVerified:
                    isInstitutionalEmail(data.institutionalEmail) || isInstitutionalEmail(normalizedEmail),
                  course: data.course || null,
                  hometown: data.hometown || null,
                  guardianName: data.guardianName || null,
                  guardianPhone: data.guardianPhone || null,
                },
              },
            }
          : {
              landlordProfile: {
                create: {
                  address: data.address || null,
                  governmentIdType: data.governmentIdType || null,
                  governmentIdRef: data.governmentIdRef || null,
                  emergencyPhone: data.phone || null,
                },
              },
            }),
      },
      include: {
        studentProfile: true,
        landlordProfile: true,
      },
    });

    await logAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      summary: `${user.role} account registered: ${user.name} (${user.email})`,
    });

    const token = signToken(user);
    const { passwordHash: _pw, ...safeUser } = user;
    res.status(201).json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        studentProfile: true,
        landlordProfile: true,
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(data.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await logAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      summary: `${user.role} logged in: ${user.email}`,
    });

    const token = signToken(user);
    const { passwordHash: _pw, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        studentProfile: true,
        landlordProfile: true,
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const { passwordHash: _pw, ...safeUser } = user;
    res.json({ user: safeUser });
  } catch (err) {
    next(err);
  }
});

const profileUpdateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: z.string().min(8).max(20).optional().nullable(),
  collegeName: z.string().optional().nullable(),
  institutionalEmail: z.string().email().optional().nullable().or(z.literal('')),
  course: z.string().optional().nullable(),
  yearOfStudy: z.string().optional().nullable(),
  hometown: z.string().optional().nullable(),
  guardianName: z.string().optional().nullable(),
  guardianPhone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  emergencyPhone: z.string().optional().nullable(),
  bio: z.string().optional().nullable(),
  governmentIdType: z.string().optional().nullable(),
  governmentIdRef: z.string().optional().nullable(),
});

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const data = profileUpdateSchema.parse(req.body);

    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(data.name ? { name: data.name.trim() } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
      },
    });

    if (req.user.role === 'STUDENT') {
      const instEmail = data.institutionalEmail || null;
      await prisma.studentProfile.upsert({
        where: { userId: req.user.id },
        create: {
          userId: req.user.id,
          collegeName: data.collegeName || null,
          institutionalEmail: instEmail,
          institutionalEmailVerified: isInstitutionalEmail(instEmail),
          course: data.course || null,
          yearOfStudy: data.yearOfStudy || null,
          hometown: data.hometown || null,
          guardianName: data.guardianName || null,
          guardianPhone: data.guardianPhone || null,
        },
        update: {
          ...(data.collegeName !== undefined ? { collegeName: data.collegeName } : {}),
          ...(data.institutionalEmail !== undefined
            ? {
                institutionalEmail: instEmail,
                institutionalEmailVerified: isInstitutionalEmail(instEmail),
              }
            : {}),
          ...(data.course !== undefined ? { course: data.course } : {}),
          ...(data.yearOfStudy !== undefined ? { yearOfStudy: data.yearOfStudy } : {}),
          ...(data.hometown !== undefined ? { hometown: data.hometown } : {}),
          ...(data.guardianName !== undefined ? { guardianName: data.guardianName } : {}),
          ...(data.guardianPhone !== undefined ? { guardianPhone: data.guardianPhone } : {}),
        },
      });
    } else if (req.user.role === 'LANDLORD') {
      await prisma.landlordProfile.upsert({
        where: { userId: req.user.id },
        create: {
          userId: req.user.id,
          address: data.address || null,
          emergencyPhone: data.emergencyPhone || null,
          bio: data.bio || null,
          governmentIdType: data.governmentIdType || null,
          governmentIdRef: data.governmentIdRef || null,
        },
        update: {
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.emergencyPhone !== undefined ? { emergencyPhone: data.emergencyPhone } : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.governmentIdType !== undefined ? { governmentIdType: data.governmentIdType } : {}),
          ...(data.governmentIdRef !== undefined ? { governmentIdRef: data.governmentIdRef } : {}),
        },
      });
    }

    const updated = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { studentProfile: true, landlordProfile: true },
    });
    const { passwordHash: _pw, ...safeUser } = updated;
    res.json({ user: safeUser });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
