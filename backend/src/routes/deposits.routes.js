const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit, createNotification, notifyAdmins } = require('../services/auditService');

const router = express.Router();

const createAgreementSchema = z.object({
  pgId: z.string().min(1),
  roomId: z.string().optional(),
  studentEmail: z.string().email().optional(),
  monthlyRent: z.number().int().min(1000).optional(),
  securityDeposit: z.number().int().min(0).optional(),
  noticePeriodDays: z.number().int().min(0).max(180).optional(),
  leaseTermMonths: z.number().int().min(1).max(36).optional(),
  startDate: z.string().optional(),
});

const releaseRequestSchema = z.object({
  requestedDeductionAmount: z.number().int().min(0).default(0),
  deductionReason: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

const partyDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  comment: z.string().min(2).max(500),
});

// List deposits visible to the current user (Student sees theirs, Landlord sees their PGs', Admin sees all)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const where =
      req.user.role === 'ADMIN'
        ? {}
        : req.user.role === 'LANDLORD'
        ? { landlordId: req.user.id }
        : { studentId: req.user.id };

    const deposits = await prisma.deposit.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        pg: { select: { id: true, name: true, area: true, depositRefundConditions: true } },
        student: { select: { id: true, name: true, email: true, phone: true } },
        landlord: { select: { id: true, name: true, email: true, phone: true } },
        agreement: true,
        approvals: {
          orderBy: { partyRole: 'asc' },
          include: { approver: { select: { id: true, name: true, role: true } } },
        },
        transactions: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, name: true, role: true } } },
        },
      },
    });

    res.json({ deposits });
  } catch (err) {
    next(err);
  }
});

// Create a Rental Agreement + Deposit Tracking Record
// Student can initiate a stay/deposit record for a PG, or Landlord can register a tenant's agreement
router.post('/agreements', requireAuth, async (req, res, next) => {
  try {
    const data = createAgreementSchema.parse(req.body);
    const pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
    if (!pg) return res.status(404).json({ error: 'PG listing not found.' });

    let studentId = req.user.id;
    if (req.user.role === 'LANDLORD' || req.user.role === 'ADMIN') {
      if (!data.studentEmail) {
        return res.status(400).json({ error: 'Please specify studentEmail when registering a tenant.' });
      }
      const student = await prisma.user.findUnique({
        where: { email: data.studentEmail.toLowerCase().trim() },
      });
      if (!student || student.role !== 'STUDENT') {
        return res.status(404).json({ error: 'Registered student account not found for that email.' });
      }
      studentId = student.id;
    }

    const depositAmount = data.securityDeposit ?? pg.securityDeposit;
    const monthlyRent = data.monthlyRent ?? pg.monthlyRentMin;
    const noticePeriodDays = data.noticePeriodDays ?? pg.noticePeriodDays;
    const leaseTermMonths = data.leaseTermMonths ?? pg.leaseTermMonths;
    const startDate = data.startDate ? new Date(data.startDate) : new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + leaseTermMonths);

    const agreement = await prisma.rentalAgreement.create({
      data: {
        pgId: pg.id,
        roomId: data.roomId || null,
        studentId,
        landlordId: pg.landlordId,
        monthlyRent,
        securityDeposit: depositAmount,
        noticePeriodDays,
        leaseTermMonths,
        startDate,
        endDate,
        status: 'ACTIVE',
        studentVerifiedForReview: true,
      },
    });

    const deposit = await prisma.deposit.create({
      data: {
        agreementId: agreement.id,
        pgId: pg.id,
        studentId,
        landlordId: pg.landlordId,
        amount: depositAmount,
        status: 'ACTIVE_TRACKED',
        approvals: {
          create: [
            { partyRole: 'STUDENT', decision: 'PENDING' },
            { partyRole: 'LANDLORD', decision: 'PENDING' },
            { partyRole: 'UNION_REP', decision: 'PENDING' },
          ],
        },
        transactions: {
          create: {
            actorId: req.user.id,
            eventType: 'DEPOSIT_RECORDED',
            amount: depositAmount,
            notes: `Rental agreement & ₹${depositAmount} refundable security deposit recorded under 3-party tracking prototype.`,
          },
        },
      },
      include: {
        approvals: true,
        transactions: true,
        agreement: true,
      },
    });

    await createNotification({
      userId: studentId === req.user.id ? pg.landlordId : studentId,
      title: 'New Lease & Deposit Record Created',
      message: `A lease and ₹${depositAmount} deposit tracking record was created for ${pg.name}.`,
      type: 'DEPOSIT',
      relatedEntityType: 'Deposit',
      relatedEntityId: deposit.id,
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'DEPOSIT_RECORDED',
      entityType: 'Deposit',
      entityId: deposit.id,
      summary: `Recorded ₹${depositAmount} deposit for ${pg.name} (3-party sign-off required for release).`,
    });

    res.status(201).json({ deposit, agreement });
  } catch (err) {
    next(err);
  }
});

// Request Deposit Release (Student or Landlord)
router.post('/:id/request-release', requireAuth, async (req, res, next) => {
  try {
    const data = releaseRequestSchema.parse(req.body);
    const deposit = await prisma.deposit.findUnique({
      where: { id: req.params.id },
      include: { pg: true },
    });
    if (!deposit) return res.status(404).json({ error: 'Deposit record not found.' });

    const isParty =
      req.user.role === 'ADMIN' ||
      deposit.studentId === req.user.id ||
      deposit.landlordId === req.user.id;
    if (!isParty) {
      return res.status(403).json({ error: 'Only the tenant, landlord, or union rep can request release.' });
    }
    if (deposit.status === 'RELEASED') {
      return res.status(400).json({ error: 'This deposit has already been released.' });
    }
    if (data.requestedDeductionAmount > deposit.amount) {
      return res.status(400).json({ error: 'Deduction cannot exceed deposit amount.' });
    }

    const updated = await prisma.deposit.update({
      where: { id: deposit.id },
      data: {
        status: 'RELEASE_REQUESTED',
        requestedDeductionAmount: data.requestedDeductionAmount,
        deductionReason: data.deductionReason || null,
        releaseRequestedAt: new Date(),
      },
    });

    await prisma.rentalAgreement.update({
      where: { id: deposit.agreementId },
      data: { status: 'EXIT_REQUESTED' },
    });

    await prisma.depositTransaction.create({
      data: {
        depositId: deposit.id,
        actorId: req.user.id,
        eventType: 'RELEASE_REQUESTED',
        amount: deposit.amount - data.requestedDeductionAmount,
        notes:
          data.notes ||
          `Deposit release requested (proposed deduction: ₹${data.requestedDeductionAmount}). Requires Student + Landlord + Union/Legal Cell sign-off.`,
      },
    });

    await notifyAdmins({
      title: 'Deposit 3-Party Release Requested',
      message: `Deposit release requested for ${deposit.pg.name} (₹${deposit.amount}). Union/Legal Cell review needed.`,
      type: 'DEPOSIT',
      relatedEntityType: 'Deposit',
      relatedEntityId: deposit.id,
    });

    await createNotification({
      userId: req.user.id === deposit.studentId ? deposit.landlordId : deposit.studentId,
      title: 'Deposit Release Initiated',
      message: `Deposit release requested for ${deposit.pg.name}. Your sign-off is required.`,
      type: 'DEPOSIT',
      relatedEntityType: 'Deposit',
      relatedEntityId: deposit.id,
    });

    res.json({ deposit: updated });
  } catch (err) {
    next(err);
  }
});

// 3-Party Approval Sign-Off (Student, Landlord, Neutral Union/Legal Cell Rep)
router.post('/:id/approve', requireAuth, async (req, res, next) => {
  try {
    const data = partyDecisionSchema.parse(req.body);
    const deposit = await prisma.deposit.findUnique({
      where: { id: req.params.id },
      include: { approvals: true, pg: true },
    });
    if (!deposit) return res.status(404).json({ error: 'Deposit record not found.' });

    let partyRole = null;
    if (req.user.role === 'ADMIN') {
      partyRole = 'UNION_REP';
    } else if (deposit.studentId === req.user.id) {
      partyRole = 'STUDENT';
    } else if (deposit.landlordId === req.user.id) {
      partyRole = 'LANDLORD';
    }

    if (!partyRole) {
      return res.status(403).json({ error: 'You are not one of the 3 authorized parties for this deposit.' });
    }

    await prisma.depositApproval.upsert({
      where: { depositId_partyRole: { depositId: deposit.id, partyRole } },
      create: {
        depositId: deposit.id,
        partyRole,
        approverId: req.user.id,
        decision: data.decision,
        comment: data.comment,
        signedAt: new Date(),
      },
      update: {
        approverId: req.user.id,
        decision: data.decision,
        comment: data.comment,
        signedAt: new Date(),
      },
    });

    const allApprovals = await prisma.depositApproval.findMany({
      where: { depositId: deposit.id },
    });

    const hasRejection = allApprovals.some((a) => a.decision === 'REJECTED');
    const allThreeApproved =
      ['STUDENT', 'LANDLORD', 'UNION_REP'].every((role) =>
        allApprovals.some((a) => a.partyRole === role && a.decision === 'APPROVED')
      );

    let newStatus = 'PARTIALLY_APPROVED';
    let releasedAt = null;
    if (hasRejection) {
      newStatus = 'DISPUTED';
    } else if (allThreeApproved) {
      newStatus = 'RELEASED';
      releasedAt = new Date();
      await prisma.rentalAgreement.update({
        where: { id: deposit.agreementId },
        data: { status: 'COMPLETED' },
      });
    }

    const updatedDeposit = await prisma.deposit.update({
      where: { id: deposit.id },
      data: {
        status: newStatus,
        ...(releasedAt ? { releasedAt } : {}),
      },
      include: {
        approvals: { include: { approver: { select: { id: true, name: true, role: true } } } },
        transactions: { orderBy: { createdAt: 'desc' } },
      },
    });

    const netRefund = deposit.amount - (deposit.requestedDeductionAmount || 0);
    await prisma.depositTransaction.create({
      data: {
        depositId: deposit.id,
        actorId: req.user.id,
        eventType:
          data.decision === 'REJECTED'
            ? 'PARTY_REJECTED'
            : allThreeApproved
            ? 'DEPOSIT_RELEASED'
            : 'PARTY_APPROVED',
        amount: netRefund,
        notes: `${partyRole} (${req.user.name}) ${data.decision}: ${data.comment}`,
      },
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `DEPOSIT_${partyRole}_${data.decision}`,
      entityType: 'Deposit',
      entityId: deposit.id,
      summary: `${partyRole} ${data.decision} deposit release for ${deposit.pg.name}. Deposit status: ${newStatus}.`,
    });

    res.json({ deposit: updatedDeposit, allThreeApproved });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
