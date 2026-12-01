require('dotenv').config();
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma');
const { recalculateSafetyScore, recalculateEcoScore, recalculateReviewStats } = require('../src/services/scoreService');

function ensureSampleUploadFiles() {
  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

  const samplePdf = Buffer.from(
    '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
    'utf8'
  );
  const files = [
    'sample_dfs_fire_noc.pdf',
    'sample_mcd_structural.pdf',
    'sample_sanctioned_plan.pdf',
    'sample_bses_electricity.pdf',
    'sample_djb_water.pdf',
    'sample_flagged_fire_noc.pdf',
    'sample_eco_walkthrough.mp4',
  ];
  for (const f of files) {
    const p = path.join(uploadDir, f);
    if (!fs.existsSync(p)) {
      fs.writeFileSync(p, samplePdf);
    }
  }
}

async function seed() {
  console.log('Seeding PROTÉGÉ database...');
  ensureSampleUploadFiles();

  // Check if already seeded
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log('Database already contains data. Skipping duplicate seed.');
    return;
  }

  const pwHash = await bcrypt.hash('Protege@2026', 10);

  const admin = await prisma.user.create({
    data: {
      name: 'Adv. Meera Nair (DUSU Legal Cell)',
      email: 'verifier@protege.in',
      passwordHash: pwHash,
      phone: '+91 98110 22334',
      role: 'ADMIN',
    },
  });

  const landlord1 = await prisma.user.create({
    data: {
      name: 'Rajesh Malhotra',
      email: 'landlord@protege.in',
      passwordHash: pwHash,
      phone: '+91 98101 44556',
      role: 'LANDLORD',
      landlordProfile: {
        create: {
          governmentIdType: 'Aadhaar + MCD Property Tax ID',
          governmentIdRef: 'MCD-SN-2026-8841',
          kycStatus: 'VERIFIED',
          address: 'Block C, Satya Niketan, South Campus, New Delhi',
          emergencyPhone: '+91 98101 44556',
          bio: 'Transparent South Campus PG operator participating in PROTÉGÉ Satya Niketan Pilot.',
        },
      },
    },
  });

  const landlord2 = await prisma.user.create({
    data: {
      name: 'Vikram Singh',
      email: 'vikram.pg@protege.in',
      passwordHash: pwHash,
      phone: '+91 98730 11223',
      role: 'LANDLORD',
      landlordProfile: {
        create: {
          governmentIdType: 'PAN',
          governmentIdRef: 'ABCVS9021K',
          kycStatus: 'PENDING',
          address: 'Gali No. 4, Satya Niketan, New Delhi',
          emergencyPhone: '+91 98730 11223',
        },
      },
    },
  });

  const student1 = await prisma.user.create({
    data: {
      name: 'Ananya Mehta',
      email: 'student@du.ac.in',
      passwordHash: pwHash,
      phone: '+91 98710 24683',
      role: 'STUDENT',
      studentProfile: {
        create: {
          collegeName: 'Sri Venkateswara College, DU South Campus',
          institutionalEmail: 'ananya.mehta@svc.du.ac.in',
          institutionalEmailVerified: true,
          course: 'B.A. (Hons) Economics',
          yearOfStudy: '2nd Year',
          hometown: 'Jaipur, Rajasthan',
          guardianName: 'Meera Mehta',
          guardianPhone: '+91 98710 24683',
        },
      },
    },
  });

  const student2 = await prisma.user.create({
    data: {
      name: 'Rohan Kapoor',
      email: 'rohan.kapoor@mlncdu.ac.in',
      passwordHash: pwHash,
      phone: '+91 98765 43210',
      role: 'STUDENT',
      studentProfile: {
        create: {
          collegeName: 'Motilal Nehru College, DU South Campus',
          institutionalEmail: 'rohan.kapoor@mlncdu.ac.in',
          institutionalEmailVerified: true,
          course: 'B.Com (Hons)',
          yearOfStudy: '3rd Year',
          hometown: 'Dewas, Madhya Pradesh',
          guardianName: 'Rajiv Kapoor',
          guardianPhone: '+91 98765 00112',
        },
      },
    },
  });

  // PG 1: Green View PG (from Thunkable prototype) — Fully Human Verified (100/100)
  const pg1 = await prisma.pgListing.create({
    data: {
      landlordId: landlord1.id,
      name: 'Green View PG',
      area: 'Lajpat Nagar III',
      address: 'House 42, Ring Road Lane, Lajpat Nagar III, New Delhi',
      landmark: '400m from Lajpat Nagar Metro Gate 2',
      latitude: 28.5677,
      longitude: 77.2433,
      genderPolicy: 'GIRLS',
      description:
        'Sunlight-ventilated student residence with dual staircases, serviced RO water filtration, and complete DFS Fire NOC + MCD structural clearance.',
      monthlyRentMin: 12500,
      monthlyRentMax: 16500,
      securityDeposit: 25000,
      noticePeriodDays: 30,
      leaseTermMonths: 6,
      depositRefundConditions:
        'Full refund within 7 days of move-out, after room inspection and return of keys. Only documented damage beyond normal wear may be deducted.',
      mealsIncluded: true,
      hasBasement: false,
      emergencyExitCount: 2,
      curfewPolicy: 'No curfew — biometric entry 24x7',
      rooms: {
        create: [
          {
            roomNumber: '201',
            sharingType: 'DOUBLE',
            monthlyRent: 12500,
            securityDeposit: 25000,
            totalBeds: 2,
            availableBeds: 1,
            floorNumber: 2,
            hasWindow: true,
            hasVentilation: true,
            amenitiesJson: JSON.stringify(['RO Water', 'Wi-Fi', 'Study Desk', 'AC', '3 Meals']),
          },
          {
            roomNumber: '302',
            sharingType: 'SINGLE',
            monthlyRent: 16500,
            securityDeposit: 25000,
            totalBeds: 1,
            availableBeds: 1,
            floorNumber: 3,
            hasWindow: true,
            hasVentilation: true,
            amenitiesJson: JSON.stringify(['Balcony', 'Attached Bath', 'Wi-Fi', 'AC', '3 Meals']),
          },
        ],
      },
    },
  });

  // PG 2: Aravalli Scholars Residency — Satya Niketan Pilot (Partially Verified)
  const pg2 = await prisma.pgListing.create({
    data: {
      landlordId: landlord1.id,
      name: 'Aravalli Scholars Residency',
      area: 'Satya Niketan',
      address: 'Plot 18, Main Satya Niketan Market Road, South Campus, New Delhi',
      landmark: 'Opposite Sri Venkateswara College Gate',
      latitude: 28.5881,
      longitude: 77.1684,
      genderPolicy: 'CO_ED',
      description:
        'Pilot-verified Satya Niketan residence with wide corridors, rooftop emergency exit, and transparent 3-party deposit protection.',
      monthlyRentMin: 11000,
      monthlyRentMax: 14500,
      securityDeposit: 20000,
      noticePeriodDays: 30,
      leaseTermMonths: 6,
      depositRefundConditions:
        'Refunded within 10 days with 3-party sign-off (Student, Landlord, DUSU Legal Cell). Zero arbitrary deductions.',
      mealsIncluded: true,
      hasBasement: false,
      emergencyExitCount: 2,
      curfewPolicy: 'Flexible with parent notification',
      rooms: {
        create: [
          {
            roomNumber: '104',
            sharingType: 'DOUBLE',
            monthlyRent: 11000,
            securityDeposit: 20000,
            totalBeds: 2,
            availableBeds: 2,
            floorNumber: 1,
            hasWindow: true,
            hasVentilation: true,
            amenitiesJson: JSON.stringify(['Fire Extinguisher', 'Wi-Fi', 'RO Water', 'Laundry']),
          },
        ],
      },
    },
  });

  // PG 3: Katra Heritage PG — Satya Niketan (UNVERIFIED + AI-flagged Fire NOC)
  const pg3 = await prisma.pgListing.create({
    data: {
      landlordId: landlord2.id,
      name: 'Katra Heritage PG',
      area: 'Satya Niketan',
      address: 'Lane 4, Interior Block, Satya Niketan, New Delhi',
      landmark: 'Near Motilal Nehru College Back Gate',
      latitude: 28.5872,
      longitude: 77.1671,
      genderPolicy: 'BOYS',
      description:
        'Budget student accommodation currently undergoing PROTÉGÉ verification. Fire NOC flagged for human inspection — NOT yet officially safe.',
      monthlyRentMin: 8500,
      monthlyRentMax: 10500,
      securityDeposit: 15000,
      noticePeriodDays: 30,
      leaseTermMonths: 11,
      depositRefundConditions: 'Subject to 30-day prior written notice and room handover.',
      mealsIncluded: false,
      hasBasement: true,
      emergencyExitCount: 1,
      curfewPolicy: '11:00 PM gate lock',
      rooms: {
        create: [
          {
            roomNumber: 'B-02',
            sharingType: 'TRIPLE',
            monthlyRent: 8500,
            securityDeposit: 15000,
            totalBeds: 3,
            availableBeds: 2,
            floorNumber: 0,
            hasWindow: false,
            hasVentilation: false,
            amenitiesJson: JSON.stringify(['Wi-Fi', 'Cooler']),
          },
        ],
      },
    },
  });

  // PG 4: North Campus Safe Stay — Mukherjee Nagar (Verified)
  const pg4 = await prisma.pgListing.create({
    data: {
      landlordId: landlord1.id,
      name: 'North Campus Safe Stay',
      area: 'Mukherjee Nagar',
      address: 'Batra Cinema Lane, Block A, Mukherjee Nagar, New Delhi',
      landmark: '350m from GTB Nagar Metro',
      latitude: 28.7082,
      longitude: 77.2134,
      genderPolicy: 'GIRLS',
      description:
        'Quiet study-oriented PG for UPSC and DU North Campus students with CCTV, verified DFS fire safety, and weekly hygiene audits.',
      monthlyRentMin: 10500,
      monthlyRentMax: 14000,
      securityDeposit: 18000,
      noticePeriodDays: 30,
      leaseTermMonths: 6,
      depositRefundConditions:
        '100% refundable within 7 days of exit clearance signed by student, owner, and union witness.',
      mealsIncluded: true,
      hasBasement: false,
      emergencyExitCount: 2,
      curfewPolicy: 'No curfew with RFID card',
      rooms: {
        create: [
          {
            roomNumber: '205',
            sharingType: 'DOUBLE',
            monthlyRent: 10500,
            securityDeposit: 18000,
            totalBeds: 2,
            availableBeds: 1,
            floorNumber: 2,
            hasWindow: true,
            hasVentilation: true,
            amenitiesJson: JSON.stringify(['Study Hall', 'CCTV', 'RO Water', '3 Meals']),
          },
        ],
      },
    },
  });

  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const lastYear = new Date();
  lastYear.setMonth(lastYear.getMonth() - 2);

  // Documents for PG1 (All 5 verified -> 100/100 Officially Safe)
  const pg1Docs = [
    {
      docType: 'FIRE_NOC',
      title: 'Delhi Fire Services Clearance NOC',
      issuerName: 'Delhi Fire Services (DFS)',
      referenceNumber: 'DFS-SC-2026-9912',
      fileUrl: '/uploads/sample_dfs_fire_noc.pdf',
      originalFileName: 'DFS_Fire_NOC_GreenView.pdf',
      status: 'VERIFIED',
    },
    {
      docType: 'STRUCTURAL_STABILITY',
      title: 'MCD Structural Stability Certificate',
      issuerName: 'Municipal Corporation of Delhi (MCD)',
      referenceNumber: 'MCD-STR-2026-4410',
      fileUrl: '/uploads/sample_mcd_structural.pdf',
      originalFileName: 'MCD_Structural_GreenView.pdf',
      status: 'VERIFIED',
    },
    {
      docType: 'SANCTIONED_BUILDING_PLAN',
      title: 'Sanctioned Building Plan',
      issuerName: 'MCD Building Dept',
      referenceNumber: 'MCD-SBP-2024-1102',
      fileUrl: '/uploads/sample_sanctioned_plan.pdf',
      originalFileName: 'Sanctioned_Plan_GreenView.pdf',
      status: 'VERIFIED',
    },
    {
      docType: 'ELECTRICITY_CONNECTION',
      title: 'BSES Rajdhani Electricity Safety Proof',
      issuerName: 'BSES Rajdhani Power Ltd',
      referenceNumber: 'BSES-CA-8812031',
      fileUrl: '/uploads/sample_bses_electricity.pdf',
      originalFileName: 'BSES_Bill_GreenView.pdf',
      status: 'VERIFIED',
    },
    {
      docType: 'WATER_SUPPLY_DOC',
      title: 'Delhi Jal Board Water Supply Documentation',
      issuerName: 'Delhi Jal Board (DJB)',
      referenceNumber: 'DJB-KNO-552910',
      fileUrl: '/uploads/sample_djb_water.pdf',
      originalFileName: 'DJB_Water_GreenView.pdf',
      status: 'VERIFIED',
    },
  ];

  for (const d of pg1Docs) {
    const created = await prisma.safetyDocument.create({
      data: {
        pgId: pg1.id,
        uploadedById: landlord1.id,
        docType: d.docType,
        title: d.title,
        issuerName: d.issuerName,
        referenceNumber: d.referenceNumber,
        fileUrl: d.fileUrl,
        originalFileName: d.originalFileName,
        mimeType: 'application/pdf',
        fileSize: 185000,
        status: d.status,
        aiFlagged: false,
        aiRiskLevel: 'LOW',
        aiFlagsJson: '[]',
        aiSummary: 'AI Format Pre-check passed. Human verifier confirmed against official Delhi format.',
        verifierId: admin.id,
        verifierNotes: 'Verified against official DFS/MCD/Utility registry.',
        issuedAt: lastYear,
        expiresAt: nextYear,
      },
    });
    await prisma.verificationRecord.create({
      data: {
        documentId: created.id,
        pgId: pg1.id,
        reviewerId: admin.id,
        action: 'APPROVED',
        previousStatus: 'PENDING',
        newStatus: 'VERIFIED',
        notes: 'Initial Satya Niketan / South Campus pilot verification approved.',
      },
    });
  }

  // PG2 docs (Partially Verified: Electricity + Water verified, Fire NOC pending)
  await prisma.safetyDocument.create({
    data: {
      pgId: pg2.id,
      uploadedById: landlord1.id,
      docType: 'FIRE_NOC',
      title: 'Delhi Fire Services Renewal Application',
      issuerName: 'Delhi Fire Services (DFS)',
      referenceNumber: 'DFS-SN-2026-3021',
      fileUrl: '/uploads/sample_dfs_fire_noc.pdf',
      originalFileName: 'DFS_Application_Aravalli.pdf',
      mimeType: 'application/pdf',
      fileSize: 142000,
      status: 'UNDER_REVIEW',
      aiFlagged: false,
      aiRiskLevel: 'LOW',
      aiSummary: 'AI Format Pre-check passed. Awaiting human verifier sign-off.',
      issuedAt: lastYear,
      expiresAt: nextYear,
    },
  });
  await prisma.safetyDocument.create({
    data: {
      pgId: pg2.id,
      uploadedById: landlord1.id,
      docType: 'ELECTRICITY_CONNECTION',
      title: 'BSES Commercial Safe Load Certificate',
      issuerName: 'BSES Rajdhani',
      referenceNumber: 'BSES-CA-449012',
      fileUrl: '/uploads/sample_bses_electricity.pdf',
      originalFileName: 'BSES_Aravalli.pdf',
      mimeType: 'application/pdf',
      fileSize: 98000,
      status: 'VERIFIED',
      verifierId: admin.id,
      verifierNotes: 'Sanctioned load matches bed count.',
      issuedAt: lastYear,
      expiresAt: nextYear,
    },
  });
  await prisma.safetyDocument.create({
    data: {
      pgId: pg2.id,
      uploadedById: landlord1.id,
      docType: 'WATER_SUPPLY_DOC',
      title: 'Delhi Jal Board Supply Bill',
      issuerName: 'Delhi Jal Board',
      referenceNumber: 'DJB-KNO-992101',
      fileUrl: '/uploads/sample_djb_water.pdf',
      originalFileName: 'DJB_Aravalli.pdf',
      mimeType: 'application/pdf',
      fileSize: 92000,
      status: 'VERIFIED',
      verifierId: admin.id,
      verifierNotes: 'Verified active municipal supply.',
      issuedAt: lastYear,
      expiresAt: nextYear,
    },
  });

  // PG3 docs (AI-Flagged suspicious Fire NOC — UNVERIFIED)
  const flaggedFlags = [
    {
      code: 'REFERENCE_FORMAT_MISMATCH',
      severity: 'MEDIUM',
      message: 'Reference "TMP-123" does not match expected DFS official prefix.',
    },
    {
      code: 'EDITING_SOFTWARE_SIGNATURE',
      severity: 'HIGH',
      message: 'PDF metadata contains consumer editor traces (Canva/Photoshop).',
    },
  ];
  await prisma.safetyDocument.create({
    data: {
      pgId: pg3.id,
      uploadedById: landlord2.id,
      docType: 'FIRE_NOC',
      title: 'Fire Safety Certificate (Flagged)',
      issuerName: 'Private Agency',
      referenceNumber: 'TMP-123',
      fileUrl: '/uploads/sample_flagged_fire_noc.pdf',
      originalFileName: 'Katra_Fire_Scan.pdf',
      mimeType: 'application/pdf',
      fileSize: 4100,
      status: 'PENDING',
      aiFlagged: true,
      aiRiskLevel: 'HIGH',
      aiFlagsJson: JSON.stringify(flaggedFlags),
      aiSummary:
        'AI Pre-check flagged 2 item(s) [Risk: HIGH]. Human verifier confirmation required before approval.',
      issuedAt: lastYear,
      expiresAt: nextYear,
    },
  });

  // PG4 docs (Verified)
  for (const d of pg1Docs.slice(0, 4)) {
    await prisma.safetyDocument.create({
      data: {
        pgId: pg4.id,
        uploadedById: landlord1.id,
        docType: d.docType,
        title: d.title,
        issuerName: d.issuerName,
        referenceNumber: d.referenceNumber + '-MN',
        fileUrl: d.fileUrl,
        originalFileName: d.originalFileName,
        mimeType: 'application/pdf',
        fileSize: 150000,
        status: 'VERIFIED',
        verifierId: admin.id,
        verifierNotes: 'Verified for Mukherjee Nagar expansion pilot.',
        issuedAt: lastYear,
        expiresAt: nextYear,
      },
    });
  }

  await recalculateSafetyScore(pg1.id);
  await recalculateSafetyScore(pg2.id);
  await recalculateSafetyScore(pg3.id);
  await recalculateSafetyScore(pg4.id);

  // Rental Agreements & 3-Party Deposit Tracking
  const agr1 = await prisma.rentalAgreement.create({
    data: {
      pgId: pg1.id,
      studentId: student1.id,
      landlordId: landlord1.id,
      monthlyRent: 12500,
      securityDeposit: 25000,
      noticePeriodDays: 30,
      leaseTermMonths: 6,
      startDate: lastYear,
      endDate: nextYear,
      status: 'EXIT_REQUESTED',
      studentVerifiedForReview: true,
    },
  });

  await prisma.deposit.create({
    data: {
      agreementId: agr1.id,
      pgId: pg1.id,
      studentId: student1.id,
      landlordId: landlord1.id,
      amount: 25000,
      status: 'PARTIALLY_APPROVED',
      requestedDeductionAmount: 0,
      releaseRequestedAt: new Date(),
      approvals: {
        create: [
          {
            partyRole: 'STUDENT',
            approverId: student1.id,
            decision: 'APPROVED',
            comment: 'Keys returned and room inspected on move-out.',
            signedAt: new Date(),
          },
          {
            partyRole: 'LANDLORD',
            approverId: landlord1.id,
            decision: 'APPROVED',
            comment: 'Room condition verified; full ₹25,000 refund approved.',
            signedAt: new Date(),
          },
          {
            partyRole: 'UNION_REP',
            decision: 'PENDING',
            comment: null,
          },
        ],
      },
      transactions: {
        create: [
          {
            actorId: student1.id,
            eventType: 'DEPOSIT_RECORDED',
            amount: 25000,
            notes: '₹25,000 security deposit logged under PROTÉGÉ 3-party approval workflow.',
          },
          {
            actorId: student1.id,
            eventType: 'PARTY_APPROVED',
            amount: 25000,
            notes: 'Student Ananya Mehta signed exit approval.',
          },
          {
            actorId: landlord1.id,
            eventType: 'PARTY_APPROVED',
            amount: 25000,
            notes: 'Landlord Rajesh Malhotra approved full refund; awaiting DUSU Legal Cell sign-off.',
          },
        ],
      },
    },
  });

  // Verified Reviews for PG1 (matching Thunkable screen)
  await prisma.review.create({
    data: {
      pgId: pg1.id,
      studentId: student1.id,
      verificationMethod: 'INSTITUTIONAL_EMAIL',
      collegeEmailUsed: 'ananya.mehta@svc.du.ac.in',
      stayDurationText: 'Stayed 10 months',
      stayVerifiedStatus: 'VERIFIED',
      overallRating: 5,
      cleanlinessRating: 5,
      safetyRating: 5,
      landlordResponsivenessRating: 4,
      comment: 'The water filter was serviced promptly, and the common areas were kept clean throughout the semester.',
    },
  });
  await prisma.review.create({
    data: {
      pgId: pg1.id,
      studentId: student2.id,
      verificationMethod: 'INSTITUTIONAL_EMAIL',
      collegeEmailUsed: 'rohan.kapoor@mlncdu.ac.in',
      stayDurationText: 'Stayed 6 months',
      stayVerifiedStatus: 'VERIFIED',
      overallRating: 4,
      cleanlinessRating: 4,
      safetyRating: 5,
      landlordResponsivenessRating: 4,
      comment: 'Rent and the deposit refund terms matched the lease. The caretaker responded quickly when the bathroom tap started leaking.',
    },
  });
  await recalculateReviewStats(pg1.id);

  // Eco-Health Utility Records & Hygiene Polls
  await prisma.utilityRecord.createMany({
    data: [
      {
        pgId: pg1.id,
        submittedById: landlord1.id,
        recordType: 'WATER_BILL',
        billingMonth: '2026-11',
        providerName: 'Delhi Jal Board',
        amountInr: 1840,
        unitsConsumed: 42000,
        fileUrl: '/uploads/sample_djb_water.pdf',
        originalFileName: 'DJB_Nov_2026.pdf',
        mimeType: 'application/pdf',
        status: 'VERIFIED',
        verifierNotes: 'Current billing period inspected.',
      },
      {
        pgId: pg1.id,
        submittedById: landlord1.id,
        recordType: 'ELECTRICITY_BILL',
        billingMonth: '2026-11',
        providerName: 'BSES Rajdhani',
        amountInr: 14200,
        unitsConsumed: 1680,
        fileUrl: '/uploads/sample_bses_electricity.pdf',
        originalFileName: 'BSES_Nov_2026.pdf',
        mimeType: 'application/pdf',
        status: 'VERIFIED',
        verifierNotes: 'Current billing period inspected.',
      },
      {
        pgId: pg1.id,
        submittedById: landlord1.id,
        recordType: 'ECO_WALKTHROUGH_VIDEO',
        billingMonth: '2026-11',
        providerName: 'Landlord Walkthrough Video',
        fileUrl: '/uploads/sample_eco_walkthrough.mp4',
        originalFileName: 'GreenView_Walkthrough.mp4',
        mimeType: 'video/mp4',
        status: 'VERIFIED',
        verifierNotes: 'Kitchen, RO purifier, and waste segregation verified.',
      },
    ],
  });

  await prisma.hygienePoll.createMany({
    data: [
      {
        pgId: pg1.id,
        studentId: student1.id,
        weekKey: '2026-W48',
        cleanlinessScore: 5,
        waterQualityScore: 5,
        kitchenHygieneScore: 4,
        wasteDisposalScore: 5,
        overallClean: true,
        comment: 'Corridors mopped daily and RO TDS checked.',
      },
      {
        pgId: pg1.id,
        studentId: student2.id,
        weekKey: '2026-W48',
        cleanlinessScore: 4,
        waterQualityScore: 5,
        kitchenHygieneScore: 4,
        wasteDisposalScore: 4,
        overallClean: true,
        comment: 'Shared dining area clean.',
      },
    ],
  });
  await recalculateEcoScore(pg1.id);

  // Complaint sample on PG3
  await prisma.complaint.create({
    data: {
      pgId: pg3.id,
      reportedById: student2.id,
      category: 'ILLEGAL_BASEMENT_WORK',
      severity: 'CRITICAL',
      title: 'Unauthorized drilling in basement without exit signage',
      description:
        'Repair work started in basement level B-02 with blocked stairwell and zero fire extinguishers visible.',
      status: 'OPEN',
    },
  });

  // Emergency contacts for Student 1 (matching Thunkable Help screen)
  await prisma.emergencyContact.createMany({
    data: [
      {
        userId: student1.id,
        name: 'Meera Sharma',
        relation: 'Mum',
        phone: '+91 98710 24683',
        isTrustedPeer: false,
      },
      {
        userId: student1.id,
        name: 'Asha Mehta',
        relation: 'Trusted Local Guardian',
        phone: '+91 98765 43210',
        isTrustedPeer: true,
      },
    ],
  });

  // Initial notifications
  await prisma.notification.create({
    data: {
      userId: admin.id,
      title: '1 AI-Flagged Fire NOC Requires Human Review',
      message: 'Katra Heritage PG (Satya Niketan) uploaded a Fire NOC flagged as HIGH risk by CV format check.',
      type: 'VERIFICATION',
      relatedEntityType: 'PgListing',
      relatedEntityId: pg3.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      actorRole: 'ADMIN',
      action: 'PILOT_DATABASE_SEEDED',
      entityType: 'System',
      entityId: 'satya-niketan-pilot',
      summary: 'Seeded Satya Niketan & Delhi student housing pilot dataset.',
    },
  });

  console.log('Seed completed successfully.');
}

seed()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
