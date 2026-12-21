import { AppLayout } from "./components/layout";
import { Switch, Route, Redirect } from "wouter";
import LandingPage from "./pages/landing";
import LoginPage from "./pages/login";
import NotFound from "./pages/not-found";
import ForbiddenPage from "./pages/forbidden";
import ServerErrorPage from "./pages/server-error";
import ProfilePage from "./pages/profile";
import LeaderboardPage from "./pages/leaderboard";

import AdminDashboardPage from "./pages/admin/dashboard";
import AdminSubjectsPage from "./pages/admin/subjects";
import AdminGroupsPage from "./pages/admin/groups";
import AdminStudentsPage from "./pages/admin/students";
import AdminTeachersPage from "./pages/admin/teachers";
import AdminParentsPage from "./pages/admin/parents";
import AdminPaymentsPage from "./pages/admin/payments";
import AdminUsersPage from "./pages/admin/users";
import AdminMeetingsPage from "./pages/admin/meetings";
import AdminExamsPage from "./pages/admin/exams";
import AdminComplaintsPage from "./pages/admin/complaints";
import AdminAuditPage from "./pages/admin/audit";
import OwnerDashboardPage from "./pages/owner/dashboard";
import OwnerCentersPage from "./pages/owner/centers";
import OwnerCenterDetailPage from "./pages/owner/center-detail";
import OwnerAiSettingsPage from "./pages/owner/ai-settings";

import TeacherDashboardPage from "./pages/teacher/dashboard";
import TeacherHomeworkPage from "./pages/teacher/homework";
import TeacherGradesPage from "./pages/teacher/grades";
import TeacherAttendancePage from "./pages/teacher/attendance";
import TeacherGroupsPage from "./pages/teacher/groups";
import TeacherTestsPage from "./pages/teacher/tests";
import TeacherExamsPage from "./pages/teacher/exams";
import TeacherComplaintsPage from "./pages/teacher/complaints";
import TeacherMeetingsPage from "./pages/teacher/meetings";
import TeacherChatPage from "./pages/teacher/chat";
import TeacherGroupChatPage from "./pages/teacher/group-chat";

import StudentDashboardPage from "./pages/student/dashboard";
import StudentHomeworkPage from "./pages/student/homework";
import StudentGradesPage from "./pages/student/grades";
import StudentTestsPage from "./pages/student/tests";
import StudentAttendancePage from "./pages/student/attendance";
import StudentExamsPage from "./pages/student/exams";
import StudentCoursesPage from "./pages/student/courses";
import StudentSchedulePage from "./pages/student/schedule";
import StudentAchievementsPage from "./pages/student/achievements";
import StudentLmsPage from "./pages/student/lms";
import StudentPaymentPage from "./pages/student/payment";
import StudentChatPage from "./pages/student/chat";
import StudentGroupChatPage from "./pages/student/group-chat";
import StudentAnnouncementsPage from "./pages/student/announcements";
import AdminCoursesPage from "./pages/admin/courses";
import AdminTestsPage from "./pages/admin/tests";
import StudentLessonPage from "./pages/student/lesson";

import ParentDashboardPage from "./pages/parent/dashboard";
import ReceptionistDashboardPage from "./pages/receptionist/dashboard";

import { useAuth } from "./components/auth-provider";

function ProtectedRoute({ path, component: Component, allowedRoles }: { path: string; component: any; allowedRoles?: string[] }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="h-screen w-full flex items-center justify-center"><div className="animate-pulse w-8 h-8 rounded-full bg-primary/50" /></div>;
  }

  if (!user) {
    return <Redirect to="/login" />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Sayt egasi administrator sahifalariga ham kira oladi.
    const ownerAsAdmin = user.role === "owner" && allowedRoles.includes("admin");
    if (!ownerAsAdmin) {
      return <ForbiddenPage homeHref={`/${user.role}`} />;
    }
  }

  return <Component />;
}

export function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/403">{() => <ForbiddenPage />}</Route>
      <Route path="/500">{() => <ServerErrorPage />}</Route>
      <Route path="/leaderboard" component={LeaderboardPage} />

      <Route>
        <AppLayout>
          <Switch>

            <Route path="/profile">
              <ProtectedRoute path="/profile" component={ProfilePage} />
            </Route>

            {/* Owner (sayt egasi) routes */}
            <Route path="/owner">
              <ProtectedRoute path="/owner" component={OwnerDashboardPage} allowedRoles={["owner"]} />
            </Route>
            <Route path="/owner/centers">
              <ProtectedRoute path="/owner/centers" component={OwnerCentersPage} allowedRoles={["owner"]} />
            </Route>
            <Route path="/owner/centers/:id">
              <ProtectedRoute path="/owner/centers/:id" component={OwnerCenterDetailPage} allowedRoles={["owner"]} />
            </Route>
            <Route path="/owner/payments">
              <ProtectedRoute path="/owner/payments" component={AdminPaymentsPage} allowedRoles={["owner"]} />
            </Route>
            <Route path="/owner/ai-settings">
              <ProtectedRoute path="/owner/ai-settings" component={OwnerAiSettingsPage} allowedRoles={["owner"]} />
            </Route>

            {/* Admin Routes */}
            <Route path="/admin">
              <ProtectedRoute path="/admin" component={AdminDashboardPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/students">
              <ProtectedRoute path="/admin/students" component={AdminStudentsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/teachers">
              <ProtectedRoute path="/admin/teachers" component={AdminTeachersPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/parents">
              <ProtectedRoute path="/admin/parents" component={AdminParentsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/groups">
              <ProtectedRoute path="/admin/groups" component={AdminGroupsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/subjects">
              <ProtectedRoute path="/admin/subjects" component={AdminSubjectsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/payments">
              <ProtectedRoute path="/admin/payments" component={AdminPaymentsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/users">
              <ProtectedRoute path="/admin/users" component={AdminUsersPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/meetings">
              <ProtectedRoute path="/admin/meetings" component={AdminMeetingsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/exams">
              <ProtectedRoute path="/admin/exams" component={AdminExamsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/complaints">
              <ProtectedRoute path="/admin/complaints" component={AdminComplaintsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/courses">
              <ProtectedRoute path="/admin/courses" component={AdminCoursesPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/tests">
              <ProtectedRoute path="/admin/tests" component={AdminTestsPage} allowedRoles={["admin"]} />
            </Route>
            <Route path="/admin/audit">
              <ProtectedRoute path="/admin/audit" component={AdminAuditPage} allowedRoles={["admin"]} />
            </Route>

            {/* Reception desk routes */}
            <Route path="/receptionist">
              <ProtectedRoute path="/receptionist" component={ReceptionistDashboardPage} allowedRoles={["receptionist"]} />
            </Route>
            <Route path="/receptionist/students">
              <ProtectedRoute path="/receptionist/students" component={AdminStudentsPage} allowedRoles={["receptionist"]} />
            </Route>
            <Route path="/receptionist/groups">
              <ProtectedRoute path="/receptionist/groups" component={AdminGroupsPage} allowedRoles={["receptionist"]} />
            </Route>
            <Route path="/receptionist/payments">
              <ProtectedRoute path="/receptionist/payments" component={AdminPaymentsPage} allowedRoles={["receptionist"]} />
            </Route>

            {/* Teacher Routes */}
            <Route path="/teacher">
              <ProtectedRoute path="/teacher" component={TeacherDashboardPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/homework">
              <ProtectedRoute path="/teacher/homework" component={TeacherHomeworkPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/grades">
              <ProtectedRoute path="/teacher/grades" component={TeacherGradesPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/attendance">
              <ProtectedRoute path="/teacher/attendance" component={TeacherAttendancePage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/groups">
              <ProtectedRoute path="/teacher/groups" component={TeacherGroupsPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/tests">
              <ProtectedRoute path="/teacher/tests" component={TeacherTestsPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/exams">
              <ProtectedRoute path="/teacher/exams" component={TeacherExamsPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/complaints">
              <ProtectedRoute path="/teacher/complaints" component={TeacherComplaintsPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/meetings">
              <ProtectedRoute path="/teacher/meetings" component={TeacherMeetingsPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/chat">
              <ProtectedRoute path="/teacher/chat" component={TeacherChatPage} allowedRoles={["teacher"]} />
            </Route>
            <Route path="/teacher/group-chat">
              <ProtectedRoute path="/teacher/group-chat" component={TeacherGroupChatPage} allowedRoles={["teacher"]} />
            </Route>

            {/* Student Routes */}
            <Route path="/student">
              <ProtectedRoute path="/student" component={StudentDashboardPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/homework">
              <ProtectedRoute path="/student/homework" component={StudentHomeworkPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/grades">
              <ProtectedRoute path="/student/grades" component={StudentGradesPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/tests">
              <ProtectedRoute path="/student/tests" component={StudentTestsPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/attendance">
              <ProtectedRoute path="/student/attendance" component={StudentAttendancePage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/exams">
              <ProtectedRoute path="/student/exams" component={StudentExamsPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/courses">
              <ProtectedRoute path="/student/courses" component={StudentCoursesPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/schedule">
              <ProtectedRoute path="/student/schedule" component={StudentSchedulePage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/achievements">
              <ProtectedRoute path="/student/achievements" component={StudentAchievementsPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/lms">
              <ProtectedRoute path="/student/lms" component={StudentLmsPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/payment">
              <ProtectedRoute path="/student/payment" component={StudentPaymentPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/chat">
              <ProtectedRoute path="/student/chat" component={StudentChatPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/group-chat">
              <ProtectedRoute path="/student/group-chat" component={StudentGroupChatPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/announcements">
              <ProtectedRoute path="/student/announcements" component={StudentAnnouncementsPage} allowedRoles={["student"]} />
            </Route>
            <Route path="/student/lesson/:id">
              <ProtectedRoute path="/student/lesson/:id" component={StudentLessonPage} allowedRoles={["student"]} />
            </Route>

            {/* Parent Routes */}
            <Route path="/parent">
              <ProtectedRoute path="/parent" component={ParentDashboardPage} allowedRoles={["parent"]} />
            </Route>
            <Route path="/parent/meetings">
              <ProtectedRoute path="/parent/meetings" component={ParentDashboardPage} allowedRoles={["parent"]} />
            </Route>

            <Route component={NotFound} />
          </Switch>
        </AppLayout>
      </Route>
    </Switch>
  );
}
