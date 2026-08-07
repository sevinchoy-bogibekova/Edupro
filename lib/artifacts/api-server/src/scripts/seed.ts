/**
 * Seed script — EduPro LMS demo ma'lumotlari
 * Idempotent: har safar mavjud seed ma'lumotlarini o'chirib qayta kiritadi.
 * Faqat test/demo muhiti uchun!
 */
import { eq, inArray } from "drizzle-orm";
import {
  db,
  usersTable,
  subjectsTable,
  teachersTable,
  parentsTable,
  studentsTable,
  groupsTable,
  homeworkTable,
  homeworkSubmissionsTable,
  attendanceTable,
  gradesTable,
  examsTable,
  examResultsTable,
  testsTable,
  paymentsTable,
  notificationsTable,
  complaintsTable,
  newsTable,
  eventsTable,
  auditLogsTable,
  coursesTable,
  courseModulesTable,
  lessonsTable,
  lessonProgressTable,
  achievementsTable,
  studentAchievementsTable,
  studentXpTable,
  contractsTable,
} from "@workspace/db";
import { hashPassword } from "../lib/auth";

// ── Yordam funksiyasi: foydalanuvchini username bo'yicha topish ─────────────
async function getUser(username: string) {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username));
  return user;
}

// ── Yordam funksiyasi: fanni nom bo'yicha topish (unique: name) ─────────────
async function getSubject(name: string) {
  const [sub] = await db
    .select()
    .from(subjectsTable)
    .where(eq(subjectsTable.name, name));
  return sub;
}

async function main() {
  console.log("EduPro LMS — ma'lumotlar bazasini tozalash va to'ldirish...");

  // ── Seed foydalanuvchi loginlari ro'yxati ─────────────────────────────────
  const seedUsernames = [
    "admin", "reception", "teacher", "teacher2",
    "student", "student2", "student3", "student4", "student5",
    "parent",
  ];

  // ── Mavjud seed foydalanuvchilarini topib o'chirish (cascade bilan) ────────
  // Foydalanuvchilarga bog'liq ma'lumotlar cascade bilan o'chadi:
  //   teachers → groups, homeworks, grades, attendance, tests, complaints
  //   students → grades, attendance, submissions, exam_results, payments, complaints
  //   parents  → students (FK)
  // Avval bog'liq jadvallarni qo'lda tozalaymiz, keyin foydalanuvchilarni.

  const existingUsers = await db
    .select({ id: usersTable.id, username: usersTable.username })
    .from(usersTable)
    .where(inArray(usersTable.username, seedUsernames));

  if (existingUsers.length > 0) {
    const userIds = existingUsers.map((u) => u.id);

    // Notifications (userId FK, no cascade)
    await db.delete(notificationsTable).where(inArray(notificationsTable.userId, userIds));

    // Students bu foydalanuvchilarga tegishli
    const seedStudents = await db
      .select({ id: studentsTable.id })
      .from(studentsTable)
      .where(inArray(studentsTable.userId, userIds));
    const studentIds = seedStudents.map((s) => s.id);

    if (studentIds.length > 0) {
      // Payments
      await db.delete(paymentsTable).where(inArray(paymentsTable.studentId, studentIds));
      // Attendance (studentId)
      await db.delete(attendanceTable).where(inArray(attendanceTable.studentId, studentIds));
      // Grades
      await db.delete(gradesTable).where(inArray(gradesTable.studentId, studentIds));
      // Exam results
      await db.delete(examResultsTable).where(inArray(examResultsTable.studentId, studentIds));
      // Homework submissions
      await db.delete(homeworkSubmissionsTable).where(inArray(homeworkSubmissionsTable.studentId, studentIds));
      // Complaints (studentId)
      await db.delete(complaintsTable).where(inArray(complaintsTable.studentId, studentIds));
    }

    // Teachers bu foydalanuvchilarga tegishli
    const seedTeachers = await db
      .select({ id: teachersTable.id })
      .from(teachersTable)
      .where(inArray(teachersTable.userId, userIds));
    const teacherIds = seedTeachers.map((t) => t.id);

    if (teacherIds.length > 0) {
      // Groups (teacherId FK) → oldin guruh bog'liq narsalar
      const seedGroups = await db
        .select({ id: groupsTable.id })
        .from(groupsTable)
        .where(inArray(groupsTable.teacherId, teacherIds));
      const groupIds = seedGroups.map((g) => g.id);

      if (groupIds.length > 0) {
        // Tests
        await db.delete(testsTable).where(inArray(testsTable.groupId, groupIds));
        // Exams (cascade deletes exam_results)
        const seedExams = await db
          .select({ id: examsTable.id })
          .from(examsTable)
          .where(inArray(examsTable.groupId, groupIds));
        if (seedExams.length > 0) {
          await db.delete(examResultsTable).where(inArray(examResultsTable.examId, seedExams.map((e) => e.id)));
          await db.delete(examsTable).where(inArray(examsTable.id, seedExams.map((e) => e.id)));
        }
        // Homework (cascade deletes submissions)
        const seedHw = await db
          .select({ id: homeworkTable.id })
          .from(homeworkTable)
          .where(inArray(homeworkTable.groupId, groupIds));
        if (seedHw.length > 0) {
          await db.delete(homeworkSubmissionsTable).where(inArray(homeworkSubmissionsTable.homeworkId, seedHw.map((h) => h.id)));
          await db.delete(homeworkTable).where(inArray(homeworkTable.id, seedHw.map((h) => h.id)));
        }
        // Attendance (groupId)
        await db.delete(attendanceTable).where(inArray(attendanceTable.groupId, groupIds));
        // Students (groupId FK, set null? — no, delete them here too via cascade logic)
        await db.delete(studentsTable).where(inArray(studentsTable.groupId, groupIds));
        await db.delete(groupsTable).where(inArray(groupsTable.id, groupIds));
      }

      // Complaints (teacherId)
      await db.delete(complaintsTable).where(inArray(complaintsTable.teacherId, teacherIds));
      await db.delete(teachersTable).where(inArray(teachersTable.id, teacherIds));
    }

    // Parents
    const seedParents = await db
      .select({ id: parentsTable.id })
      .from(parentsTable)
      .where(inArray(parentsTable.userId, userIds));
    if (seedParents.length > 0) {
      const parentIds = seedParents.map((p) => p.id);
      await db.delete(studentsTable).where(inArray(studentsTable.parentId, parentIds));
      await db.delete(parentsTable).where(inArray(parentsTable.id, parentIds));
    }

    // Audit logs (userId FK, no cascade)
    await db.delete(auditLogsTable).where(inArray(auditLogsTable.userId, userIds));

    // Foydalanuvchilarni o'chirish
    await db.delete(usersTable).where(inArray(usersTable.id, userIds));
  }

  // Demo yangiliklar va tadbirlarni ham tozalaymiz (title bo'yicha)
  const seedNewsTitles = [
    "EduPro — mintaqaviy ta'lim mukofoti sohibi",
    "Yangi kompyuter xonasi ochildi",
  ];
  const seedEventTitles = ["Ota-onalar majlisi", "Yozgi fan olimpiadasi"];
  for (const title of seedNewsTitles) {
    await db.delete(newsTable).where(eq(newsTable.title, title));
  }
  for (const title of seedEventTitles) {
    await db.delete(eventsTable).where(eq(eventsTable.title, title));
  }

  console.log("✓ Eski seed ma'lumotlari o'chirildi");

  // ═══════════════════════════════════════════════════════════════════════════
  // PAROLLAR
  // ═══════════════════════════════════════════════════════════════════════════
  const [adminHash, receptionHash, teacherHash, studentHash, parentHash] = await Promise.all([
    hashPassword("Admin@12345"),
    hashPassword("Reception@12345"),
    hashPassword("Teacher@12345"),
    hashPassword("Student@12345"),
    hashPassword("Parent@12345"),
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // FANLAR (subjects.name unique — upsert)
  // ═══════════════════════════════════════════════════════════════════════════
  await db
    .insert(subjectsTable)
    .values([{ name: "Matematika" }, { name: "Ingliz tili" }, { name: "Fizika" }])
    .onConflictDoNothing(); // unique(name) — xavfsiz

  const math = (await getSubject("Matematika"))!;
  const eng  = (await getSubject("Ingliz tili"))!;
  const phys = (await getSubject("Fizika"))!;

  if (!math || !eng || !phys) throw new Error("Fan yaratishda xato yuz berdi");

  // ═══════════════════════════════════════════════════════════════════════════
  // FOYDALANUVCHILAR — yangi kiritildi (o'chirganimiz uchun conflict yo'q)
  // ═══════════════════════════════════════════════════════════════════════════
  const [adminUser] = await db
    .insert(usersTable)
    .values({ username: "admin", passwordHash: adminHash, role: "admin", firstName: "Aziz", lastName: "Karimov", phone: "+998901234567" })
    .returning();

  const [receptionUser] = await db
    .insert(usersTable)
    .values({ username: "reception", passwordHash: receptionHash, role: "receptionist", firstName: "Madina", lastName: "Qabulxona", phone: "+998901234568" })
    .returning();

  const [teacherUser] = await db
    .insert(usersTable)
    .values({ username: "teacher", passwordHash: teacherHash, role: "teacher", firstName: "Bekzod", lastName: "Yusupov", phone: "+998901112233" })
    .returning();

  const [teacherUser2] = await db
    .insert(usersTable)
    .values({ username: "teacher2", passwordHash: teacherHash, role: "teacher", firstName: "Dilnoza", lastName: "Rashidova", phone: "+998902223344" })
    .returning();

  const [parentUser] = await db
    .insert(usersTable)
    .values({ username: "parent", passwordHash: parentHash, role: "parent", firstName: "Farida", lastName: "Tosheva", phone: "+998903334455" })
    .returning();

  // O'quvchilar
  const studentUsersData = [
    { username: "student",  firstName: "Jasur",  lastName: "Toshev",    birthDate: "2010-05-12", address: "Toshkent, Yunusobod tumani" },
    { username: "student2", firstName: "Malika", lastName: "Ergasheva", birthDate: "2011-03-20", address: "Toshkent, Mirzo Ulug'bek" },
    { username: "student3", firstName: "Sardor", lastName: "Aliyev",    birthDate: "2010-08-15", address: "Toshkent, Chilonzor" },
    { username: "student4", firstName: "Ziyoda", lastName: "Nazarova",  birthDate: "2011-01-07", address: "Toshkent, Shayxontohur" },
    { username: "student5", firstName: "Bobur",  lastName: "Karimov",   birthDate: "2010-11-23", address: "Toshkent, Olmazor" },
  ];

  const studentUserRows = await db
    .insert(usersTable)
    .values(studentUsersData.map((d) => ({ username: d.username, passwordHash: studentHash, role: "student" as const, firstName: d.firstName, lastName: d.lastName })))
    .returning();

  if (!adminUser || !receptionUser || !teacherUser || !teacherUser2 || !parentUser || studentUserRows.length !== 5) {
    throw new Error("Foydalanuvchi yaratishda xato");
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PROFIL JADVALLARI
  // ═══════════════════════════════════════════════════════════════════════════
  const [teacher] = await db
    .insert(teachersTable)
    .values({ userId: teacherUser.id, subjectId: math.id, experienceYears: 8 })
    .returning();

  const [teacher2] = await db
    .insert(teachersTable)
    .values({ userId: teacherUser2.id, subjectId: eng.id, experienceYears: 5 })
    .returning();

  const [parent] = await db
    .insert(parentsTable)
    .values({ userId: parentUser.id })
    .returning();

  if (!teacher || !teacher2 || !parent) throw new Error("Profil yaratishda xato");

  // ═══════════════════════════════════════════════════════════════════════════
  // GURUH
  // ═══════════════════════════════════════════════════════════════════════════
  const [group] = await db
    .insert(groupsTable)
    .values({ name: "Matematika-101", teacherId: teacher.id, subjectId: math.id, startDate: "2026-01-15", endDate: "2026-12-15" })
    .returning();

  if (!group) throw new Error("Guruh yaratishda xato");

  // ═══════════════════════════════════════════════════════════════════════════
  // O'QUVCHILAR
  // ═══════════════════════════════════════════════════════════════════════════
  const studentProfiles = await db
    .insert(studentsTable)
    .values(
      studentUserRows.map((u, i) => ({
        userId: u.id,
        parentId: parent.id,
        groupId: group.id,
        birthDate: studentUsersData[i].birthDate,
        address: studentUsersData[i].address,
      }))
    )
    .returning();

  if (studentProfiles.length !== 5) throw new Error("O'quvchi profil yaratishda xato");

  const [mainStudent, ...extraStudents] = studentProfiles;

  // ═══════════════════════════════════════════════════════════════════════════
  // BAHOLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(gradesTable).values([
    { studentId: mainStudent.id, subjectId: math.id, teacherId: teacher.id, value: 92, comment: "Juda yaxshi!", date: "2026-07-01" },
    { studentId: mainStudent.id, subjectId: math.id, teacherId: teacher.id, value: 85, comment: "Yaxshi ishladi", date: "2026-07-03" },
    { studentId: mainStudent.id, subjectId: math.id, teacherId: teacher.id, value: 78, comment: "Harakat qiling", date: "2026-07-05" },
    { studentId: mainStudent.id, subjectId: math.id, teacherId: teacher.id, value: 95, comment: "A'lo natija!", date: "2026-07-07" },
    { studentId: mainStudent.id, subjectId: math.id, teacherId: teacher.id, value: 88, comment: "Davom eting", date: "2026-07-08" },
    // Qo'shimcha o'quvchilar baholar
    { studentId: extraStudents[0].id, subjectId: math.id, teacherId: teacher.id, value: 90, date: "2026-07-05" },
    { studentId: extraStudents[1].id, subjectId: math.id, teacherId: teacher.id, value: 75, date: "2026-07-05" },
    { studentId: extraStudents[2].id, subjectId: math.id, teacherId: teacher.id, value: 82, date: "2026-07-05" },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // DAVOMAT
  // ═══════════════════════════════════════════════════════════════════════════
  const attendanceRows: {
    groupId: number; studentId: number; date: string;
    status: string; markedBy: number;
  }[] = [];
  const attendanceDates = ["2026-07-07", "2026-07-08", "2026-07-09"];
  for (const date of attendanceDates) {
    for (const st of studentProfiles) {
      const status = (date === "2026-07-09" && st.id === mainStudent.id) ? "late" : "present";
      attendanceRows.push({ groupId: group.id, studentId: st.id, date, status, markedBy: teacherUser.id });
    }
  }
  await db.insert(attendanceTable).values(attendanceRows);

  // ═══════════════════════════════════════════════════════════════════════════
  // UYA VAZIFALAR
  // ═══════════════════════════════════════════════════════════════════════════
  const [hw1] = await db
    .insert(homeworkTable)
    .values({
      groupId: group.id, subjectId: math.id, teacherId: teacher.id,
      title: "Algebra — tenglamalar",
      description: "1-bet, 5-12-masalalar. Har bir masalani ko'rsatma bilan yechib keling.",
      dueDate: new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
    })
    .returning();

  await db.insert(homeworkTable).values({
    groupId: group.id, subjectId: math.id, teacherId: teacher.id,
    title: "Geometriya — uchburchaklar",
    description: "Uchburchaklarning barcha turlarini jadval ko'rinishida taqqoslang.",
    dueDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  });

  const [hwPast] = await db
    .insert(homeworkTable)
    .values({
      groupId: group.id, subjectId: math.id, teacherId: teacher.id,
      title: "Arifmetik progressiya",
      description: "Darslikdagi 3-mashq (25-bet) ni bajaring.",
      dueDate: new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10),
    })
    .returning();

  // Topshirilgan vazifa
  if (hwPast) {
    await db.insert(homeworkSubmissionsTable).values({
      homeworkId: hwPast.id,
      studentId: mainStudent.id,
      content: "Barcha masalalarni yechdim. Javoblar qo'shimcha varaqda.",
      status: "graded",
      grade: 90,
      teacherComment: "Yaxshi bajardingiz! Lekin 3-masalada xato bor.",
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // IMTIHONLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(examsTable).values([
    { groupId: group.id, subjectId: math.id, title: "Yarim yillik imtihon", examDate: "2026-07-25", maxScore: 100 },
    { groupId: group.id, subjectId: math.id, title: "Algebra bo'limi yakuni", examDate: "2026-08-10", maxScore: 100 },
  ]);

  const [pastExam] = await db
    .insert(examsTable)
    .values({ groupId: group.id, subjectId: math.id, title: "1-chorak imtihoni", examDate: "2026-06-15", maxScore: 100 })
    .returning();

  if (pastExam) {
    await db.insert(examResultsTable).values({ examId: pastExam.id, studentId: mainStudent.id, score: 88 });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(testsTable).values({
    groupId: group.id,
    subjectId: math.id,
    teacherId: teacher.id,
    title: "Algebra testi — 1-mavzu",
    questions: [
      { question: "2 + 2 = ?", options: ["3", "4", "5", "6"], correctIndex: 1 },
      { question: "x + 5 = 10 bo'lsa, x = ?", options: ["3", "5", "10", "15"], correctIndex: 1 },
      { question: "3 × 7 = ?", options: ["18", "20", "21", "24"], correctIndex: 2 },
    ],
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TO'LOVLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(paymentsTable).values([
    { studentId: mainStudent.id,        amount: 500000, status: "paid",    month: "2026-06", paidDate: "2026-06-05" },
    { studentId: mainStudent.id,        amount: 500000, status: "unpaid",  month: "2026-07" },
    { studentId: extraStudents[0].id,   amount: 500000, status: "paid",    month: "2026-07", paidDate: "2026-07-02" },
    { studentId: extraStudents[1].id,   amount: 500000, paidAmount: 200000, status: "partial", month: "2026-07" },
    { studentId: extraStudents[2].id,   amount: 500000, status: "unpaid",  month: "2026-07" },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // SHARTNOMALAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(contractsTable).values([
    {
      studentId: mainStudent.id,
      contractNumber: "18/04/26",
      amount: 4800000,
      signedAt: new Date("2026-04-14T16:37:37+05:00"),
      status: "active",
      notes: "Dizayn intereri kursi bo'yicha o'quv shartnomasi.",
    },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // BILDIRISHNOMALAR
  // ═══════════════════════════════════════════════════════════════════════════
  const mainStudentUser = studentUserRows.find((u) => u.username === "student")!;
  await db.insert(notificationsTable).values([
    { userId: parentUser.id,        title: "Yangi baho qo'yildi",   message: "Jasur matematikadan 92 ball oldi.",            type: "grade"   },
    { userId: parentUser.id,        title: "To'lov eslatmasi",      message: "Iyul oyi to'lovi hali amalga oshirilmagan.",   type: "payment" },
    { userId: mainStudentUser.id,   title: "Yangi uyga vazifa",     message: "Algebra — tenglamalar topshirig'i berildi.",   type: "homework" },
    { userId: mainStudentUser.id,   title: "Imtihon eslatmasi",     message: "Yarim yillik imtihon 25-iyulda bo'lib o'tadi.", type: "exam"   },
    { userId: teacherUser.id,       title: "Shikoyat kelib tushdi", message: "Jasur Toshev haqida ota-onadan shikoyat.",     type: "complaint" },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // SHIKOYATLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(complaintsTable).values({
    teacherId: teacher.id,
    studentId: mainStudent.id,
    text: "Jasur bu hafta darsga ikki marta kechikdi.",
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // YANGILIKLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(newsTable).values([
    { title: "EduPro — mintaqaviy ta'lim mukofoti sohibi",   content: "Markazimiz bu yil STEM yo'nalishida mukammallik uchun tan olindi." },
    { title: "Yangi kompyuter xonasi ochildi",               content: "O'quvchilar endi zamonaviy jihozlangan yangi kompyuter xonasidan foydalana oladi." },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // TADBIRLAR
  // ═══════════════════════════════════════════════════════════════════════════
  await db.insert(eventsTable).values([
    { title: "Ota-onalar majlisi",    description: "Farzandingizning o'qituvchilari bilan uchrashing.", eventDate: "2026-07-20", type: "meeting" },
    { title: "Yozgi fan olimpiadasi", description: "O'quvchilar fan loyihalarini namoyish etadi.",      eventDate: "2026-08-05", type: "event"   },
  ]);

  // ═══════════════════════════════════════════════════════════════════════════
  // ACHIEVEMENTS (predefined 12 ta)
  // ═══════════════════════════════════════════════════════════════════════════
  const achievementDefs = [
    { key: "first_step",       title: "Birinchi qadam",    description: "Birinchi darsni tugatish",          icon: "🎓", xpReward: 50,  conditionType: "lessons_completed", conditionValue: 1    },
    { key: "bookworm",         title: "Kitobxon",           description: "5 ta darsni tugatish",             icon: "📚", xpReward: 100, conditionType: "lessons_completed", conditionValue: 5    },
    { key: "knowledge_rocket", title: "Bilim raketa",       description: "20 ta darsni tugatish",            icon: "🚀", xpReward: 200, conditionType: "lessons_completed", conditionValue: 20   },
    { key: "fifty_lessons",    title: "Ellik dars",         description: "50 ta darsni tugatish",            icon: "🏅", xpReward: 500, conditionType: "lessons_completed", conditionValue: 50   },
    { key: "week_fire",        title: "Haftalik alanga",    description: "7 kun ketma-ket davomat",          icon: "🔥", xpReward: 150, conditionType: "streak_days",       conditionValue: 7    },
    { key: "month_streak",     title: "Oylik ketma-ketlik", description: "30 kun ketma-ket davomat",         icon: "🌋", xpReward: 500, conditionType: "streak_days",       conditionValue: 30   },
    { key: "course_done",      title: "Kurs tugallandi",    description: "Kursni to'liq tugatish",           icon: "🏆", xpReward: 1000,conditionType: "lessons_completed", conditionValue: 999  },
    { key: "excellent",        title: "A'lochi",            description: "9 yoki undan yuqori baho olish",   icon: "💯", xpReward: 100, conditionType: "high_grades",       conditionValue: 1    },
    { key: "hardworker",       title: "Mehnatkor",          description: "10 ta vazifa topshirish",          icon: "📝", xpReward: 200, conditionType: "homework_submitted", conditionValue: 10   },
    { key: "attendance_star",  title: "Davomat yulduzi",    description: "95% davomat ko'rsatkichi",        icon: "⭐", xpReward: 300, conditionType: "attendance_rate",   conditionValue: 95   },
    { key: "thousand_xp",      title: "Minglik",            description: "1000 XP to'plash",                icon: "💰", xpReward: 100, conditionType: "xp_earned",         conditionValue: 1000 },
    { key: "xp_king",          title: "Tajriba qiroli",     description: "5000 XP to'plash",                icon: "👑", xpReward: 500, conditionType: "xp_earned",         conditionValue: 5000 },
  ];

  // Achievements ni tozalab qayta kiritamiz
  await db.delete(achievementsTable);
  await db.insert(achievementsTable).values(achievementDefs);

  // ═══════════════════════════════════════════════════════════════════════════
  // KURS (group uchun)
  // ═══════════════════════════════════════════════════════════════════════════
  // Avval mavjud kurs ma'lumotlarini o'chiramiz
  await db.delete(lessonProgressTable);
  await db.delete(studentAchievementsTable);
  await db.delete(studentXpTable);
  await db.delete(coursesTable);

  const [course] = await db.insert(coursesTable).values({
    groupId: group.id,
    title: "Matematika — Algebra va Geometriya",
    description: "Zamonaviy matematika bo'yicha to'liq kurs. Algebra asoslaridan tortib geometriya va trigonometriyagacha.",
    imageUrl: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=800&q=80",
    totalDays: 90,
    schedule: "Dush, Chor, Juma — 14:00–16:00",
  }).returning();

  // Modullar
  const moduleDefs = [
    { title: "1-Modul: Algebra asoslari",      order: 1 },
    { title: "2-Modul: Tengsizliklar",          order: 2 },
    { title: "3-Modul: Geometriya kirish",      order: 3 },
    { title: "4-Modul: Trigonometriya",         order: 4 },
  ];
  const insertedModules = await db.insert(courseModulesTable).values(
    moduleDefs.map((m) => ({ ...m, courseId: course.id }))
  ).returning();

  // Darslar (har modulda 4-5 ta)
  const lessonsByModule: Record<number, { title: string; durationMin: number; order: number; isLocked: boolean }[]> = {
    0: [
      { title: "O'zgaruvchilar va ifodalar",   durationMin: 45, order: 1, isLocked: false },
      { title: "Tenglamalar — 1-daraja",        durationMin: 45, order: 2, isLocked: false },
      { title: "Tenglamalar — 2-daraja",        durationMin: 50, order: 3, isLocked: false },
      { title: "Ko'paytirish formulalari",      durationMin: 45, order: 4, isLocked: false },
      { title: "Modul nazorat ishi",            durationMin: 60, order: 5, isLocked: false },
    ],
    1: [
      { title: "Chiziqli tengsizliklar",        durationMin: 45, order: 1, isLocked: false },
      { title: "Kvadrat tengsizliklar",         durationMin: 50, order: 2, isLocked: false },
      { title: "Tengsizliklar tizimi",          durationMin: 45, order: 3, isLocked: false },
      { title: "Amaliy masalalar",              durationMin: 45, order: 4, isLocked: true  },
    ],
    2: [
      { title: "Nuqta, to\'g\'ri chiziq, tekislik", durationMin: 40, order: 1, isLocked: true },
      { title: "Burchaklar va turlari",         durationMin: 45, order: 2, isLocked: true  },
      { title: "Uchburchaklar",                 durationMin: 50, order: 3, isLocked: true  },
      { title: "To\'rtburchaklar",              durationMin: 45, order: 4, isLocked: true  },
      { title: "Aylana va doira",               durationMin: 45, order: 5, isLocked: true  },
    ],
    3: [
      { title: "Burchakning trigonometrik funksiyalari", durationMin: 50, order: 1, isLocked: true },
      { title: "Asosiy trigonometrik formulalar",        durationMin: 45, order: 2, isLocked: true },
      { title: "Trigonometrik tenglamalar",              durationMin: 50, order: 3, isLocked: true },
      { title: "Yakuniy imtihon tayyorgarligi",          durationMin: 60, order: 4, isLocked: true },
    ],
  };

  for (let i = 0; i < insertedModules.length; i++) {
    const mod = insertedModules[i];
    const lessons = lessonsByModule[i] ?? [];
    if (lessons.length > 0 && mod) {
      await db.insert(lessonsTable).values(
        lessons.map((l) => ({ ...l, moduleId: mod.id }))
      );
    }
  }

  // Student uchun bir nechta darsni tugatgan holat + XP
  // Birinchi moduldan 3 ta darsni tugatamiz (demo uchun)
  const firstModuleLessons = await db
    .select()
    .from(lessonsTable)
    .where(eq(lessonsTable.moduleId, insertedModules[0]!.id));

  if (firstModuleLessons.length >= 3) {
    const toComplete = firstModuleLessons.slice(0, 3);
    await db.insert(lessonProgressTable).values(
      toComplete.map((l) => ({ studentId: mainStudent.id, lessonId: l.id }))
    );
  }

  // XP: 3 dars × 10 XP = 30 XP
  await db.insert(studentXpTable).values({ studentId: mainStudent.id, xp: 30 });

  console.log("\n✅ Seed muvaffaqiyatli tugadi!");
  console.log("\n🔑 Test loginlar:");
  console.log("  Admin:    admin    / Admin@12345");
  console.log("  Reception: reception / Reception@12345");
  console.log("  Teacher:  teacher  / Teacher@12345");
  console.log("  Student:  student  / Student@12345");
  console.log("  Parent:   parent   / Parent@12345");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seed xatosi:", err);
  process.exit(1);
});
