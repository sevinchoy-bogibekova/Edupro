from django.urls import path
from api.utils import method_router
from api.views import (
    auth, students, teachers, parents, groups, subjects,
    attendance, grades, exams, homework, tests, payments,
    complaints, content, contracts, meetings, messages,
    notifications, courses, leaderboard, achievements,
    audit, users, dashboard, public, health, group_chat, app, owner,
)
 
urlpatterns = [
    # Health
    path("healthz", health.healthz),
 
    # Auth
    path("auth/login", auth.login),
    path("auth/logout", auth.logout),
    path("auth/me", method_router(GET=auth.me, PATCH=auth.update_profile)),
    path("auth/profile", auth.update_profile),
    path("auth/password", auth.change_password),
 
    # Users (admin)
    path("users", method_router(GET=users.list_users, POST=users.create_user)),
    path("users/<int:pk>/reset-password", users.reset_password),
    path("users/<int:pk>/username", users.update_username),
    path("users/<int:pk>/center", users.update_user_center),
    path("users/<int:pk>/active", users.set_user_active),
    path("users/<int:pk>/logout-all", users.logout_user_sessions),
 
    # Subjects
    path("subjects", method_router(GET=subjects.list_subjects, POST=subjects.create_subject)),
    path("subjects/<int:pk>", method_router(GET=subjects.get_subject, PATCH=subjects.update_subject, DELETE=subjects.delete_subject)),
 
    # Teachers
    path("teachers", method_router(GET=teachers.list_teachers, POST=teachers.create_teacher)),
    path("teachers/<int:pk>", method_router(GET=teachers.get_teacher, PATCH=teachers.update_teacher, DELETE=teachers.delete_teacher)),
 
    # Parents
    path("parents", method_router(GET=parents.list_parents, POST=parents.create_parent)),
    path("parents/<int:pk>", method_router(GET=parents.get_parent, PATCH=parents.update_parent, DELETE=parents.delete_parent)),
 
    # Students
    path("students", method_router(GET=students.list_students, POST=students.create_student)),
    path("students/export", students.export_students),
    path("students/import", students.import_students),
    path("students/<int:pk>", method_router(GET=students.get_student, PATCH=students.update_student, DELETE=students.delete_student)),
 
    # Groups
    path("groups", method_router(GET=groups.list_groups, POST=groups.create_group)),
    path("groups/<int:pk>", method_router(GET=groups.get_group, PATCH=groups.update_group, DELETE=groups.delete_group)),
    path("groups/<int:pk>/activate", groups.activate_group),
 
    # Attendance
    path("attendance", method_router(GET=attendance.list_attendance, POST=attendance.bulk_attendance)),
    path("attendance/bulk", attendance.bulk_attendance),
    path("attendance/<int:pk>", method_router(PATCH=attendance.update_attendance, DELETE=attendance.delete_attendance)),
 
    # Grades
    path("grades", method_router(GET=grades.list_grades, POST=grades.create_grade)),
    path("grades/<int:pk>", method_router(PATCH=grades.update_grade, DELETE=grades.delete_grade)),
 
    # Exams
    path("exams", method_router(GET=exams.list_exams, POST=exams.create_exam)),
    path("exams/<int:pk>", method_router(GET=exams.get_exam, PATCH=exams.update_exam, DELETE=exams.delete_exam)),
    path("exams/<int:pk>/results", method_router(GET=exams.exam_results, POST=exams.submit_exam_results)),
 
    # Homework
    path("homework", method_router(GET=homework.list_homework, POST=homework.create_homework)),
    path("homework/<int:pk>", method_router(PATCH=homework.update_homework, DELETE=homework.delete_homework)),
    path("homework/<int:pk>/submissions", method_router(GET=homework.list_submissions, POST=homework.submit_homework)),
    path("submissions/<int:pk>/grade", homework.grade_submission),
 
    # Tests
    path("tests", method_router(GET=tests.list_tests, POST=tests.create_test)),
    path("tests/generate-ai", tests.generate_test_ai),
    path("tests/import-questions", tests.import_test_questions),
    path("tests/<int:pk>", method_router(GET=tests.get_test, PATCH=tests.update_test, DELETE=tests.delete_test)),
    path("tests/<int:pk>/take", tests.take_test),
    path("tests/<int:pk>/submit", tests.submit_test),
    path("tests/<int:pk>/submissions", tests.test_submissions),
 
    # Payments
    path("payments", method_router(GET=payments.list_payments, POST=payments.create_payment)),
    path("payments/group-summary", payments.group_payment_summary),
    path("payments/debtors", payments.list_debtors),
    path("payments/<int:pk>", method_router(PATCH=payments.update_payment, DELETE=payments.delete_payment)),
 
    # Complaints
    path("complaints", method_router(GET=complaints.list_complaints, POST=complaints.create_complaint)),
    path("complaints/<int:pk>", method_router(PATCH=complaints.update_complaint, DELETE=complaints.delete_complaint)),
 
    # News
    path("news", method_router(GET=content.list_news, POST=content.create_news)),
    path("news/<int:pk>", method_router(PATCH=content.update_news, DELETE=content.delete_news)),
 
    # Events
    path("events", method_router(GET=content.list_events, POST=content.create_event)),
    path("events/<int:pk>", method_router(PATCH=content.update_event, DELETE=content.delete_event)),
 
    # Contracts
    path("contracts", method_router(GET=contracts.list_contracts, POST=contracts.create_contract)),
    path("contracts/<int:pk>", method_router(PATCH=contracts.update_contract, DELETE=contracts.delete_contract)),
 
    # Meetings
    path("meetings", method_router(GET=meetings.list_meetings, POST=meetings.create_meeting)),
    path("meetings/<int:pk>", method_router(PATCH=meetings.update_meeting, DELETE=meetings.delete_meeting)),
 
    # Private messages (1-on-1)
    path("messages", messages.list_messages),
    path("messages/send", messages.send_message),
    path("messages/<int:pk>/read", method_router(PATCH=messages.mark_message_read)),
 
    # Notifications
    path("notifications", notifications.list_notifications),
    path("notifications/send", notifications.send_notification),
    path("notifications/unread-count", notifications.unread_count),
    path("notifications/<int:pk>/read", notifications.mark_read),
 
    # Courses (order matters — specific before generic)
    path("courses/my", courses.my_courses),
    path("courses/all", courses.all_courses),
    path("courses", method_router(POST=courses.create_course)),
    path("courses/<int:pk>", method_router(PATCH=courses.update_course, DELETE=courses.delete_course)),
    path("courses/<int:course_id>/detail", courses.student_course_detail),
    path("courses/<int:course_id>/modules", method_router(POST=courses.create_module)),
    path("courses/modules/<int:module_id>", method_router(PATCH=courses.update_module, DELETE=courses.delete_module)),
    path("courses/modules/<int:module_id>/lessons", method_router(POST=courses.create_lesson)),
    path("courses/lessons/<int:lesson_id>", method_router(GET=courses.get_lesson, PATCH=courses.update_lesson, DELETE=courses.delete_lesson)),
    path("courses/lessons/<int:lesson_id>/complete", courses.complete_lesson),
    path("courses/lessons/<int:lesson_id>/ai", courses.get_lesson_ai),
    path("courses/lessons/<int:lesson_id>/quiz/submit", courses.submit_lesson_quiz),
 
    # Group chats
    path("group-chats", group_chat.list_group_chats),
    path("group-chats/<int:chat_id>", method_router(GET=group_chat.get_group_chat, PATCH=group_chat.update_group_chat)),
    path("group-chats/<int:chat_id>/messages", group_chat.send_group_message),
    path("group-chats/messages/<int:msg_id>", method_router(DELETE=group_chat.delete_group_message)),
 
    # Leaderboard
    path("leaderboard/students", leaderboard.leaderboard_students),
    path("leaderboard/teachers", leaderboard.leaderboard_teachers),
    path("leaderboard/group", leaderboard.leaderboard_group),
 
    # Achievements
    path("achievements", achievements.list_achievements),
    path("student/xp", achievements.student_xp),
 
    # Audit
    path("audit-logs", audit.list_audit_logs),
    path("audit-logs/stats", audit.audit_stats),
 
    # Dashboard
    path("dashboard/admin", dashboard.admin_dashboard),
    path("dashboard/receptionist", dashboard.receptionist_dashboard),
    path("dashboard/teacher", dashboard.teacher_dashboard),
    path("dashboard/student", dashboard.student_dashboard),
    path("dashboard/parent", dashboard.parent_dashboard),
 
    # Public
    path("public/stats", public.public_stats),
    path("public/top-students", public.public_top_students),
    path("public/top-teachers", public.public_top_teachers),
    path("public/news", public.public_news),
    path("public/events", public.public_events),

    # Mobil ilova (APK) ma'lumoti
    path("app/android", app.android_app),

    # Sayt egasi (owner) — markazlar va daromad hisoboti
    path("owner/overview", owner.overview),
    path("owner/centers", owner.centers),
    path("owner/centers/<int:pk>", owner.center_detail),
    path("owner/centers/<int:pk>/admin", owner.center_admin),
    path("owner/students", owner.owner_students),
    path("owner/students/<int:pk>/center", owner.assign_student_center),
    path("owner/payments", owner.owner_payments),

    # Sayt egasi: AI sozlamalari
    path("owner/ai-settings", owner.ai_settings),
    path("owner/ai-settings/save", owner.update_ai_settings),
    path("owner/ai-settings/test", owner.test_ai_settings),

    # Sayt egasi: shaxsiy yozishmalar nazorati
    path("owner/messages", messages.owner_conversations),
    path("owner/messages/thread", messages.owner_thread),
    path("owner/messages/<int:pk>", messages.delete_private_message),
]