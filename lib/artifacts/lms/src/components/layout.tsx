import { Link, useLocation } from "wouter";
import { useAuth } from "./auth-provider";
import { useTheme } from "./theme-provider";
import { useState } from "react";
import { 
  Sidebar, 
  SidebarContent, 
  SidebarGroup, 
  SidebarGroupContent, 
  SidebarGroupLabel, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuButton, 
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  SidebarFooter
} from "./ui/sidebar";
import { 
  BookOpen, Users, UserSquare, Calendar, CreditCard, ClipboardList, 
  LayoutDashboard, LogOut, Moon, Sun, Bell, Award, Newspaper, MessageSquare, BookMarked, CheckSquare, Shield, User, Trophy, CalendarDays, Monitor, ChevronDown, ChevronRight, History
} from "lucide-react";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useGetUnreadNotificationCount, useListNotifications, useMarkNotificationRead, useLogout } from "@workspace/api-client-react";
import { ScrollArea } from "./ui/scroll-area";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { InstallAppHeaderButton } from "./install-app";

const roleLabels: Record<string, string> = {
  owner: "Sayt egasi",
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

const roleNavigation = {
  owner: [
    { title: "Daromad paneli", href: "/owner", icon: LayoutDashboard },
    { title: "Markazlar", href: "/owner/centers", icon: Monitor },
    { title: "To'lovlar", href: "/owner/payments", icon: CreditCard },
    { title: "O'quvchilar", href: "/admin/students", icon: Users },
    { title: "O'qituvchilar", href: "/admin/teachers", icon: UserSquare },
    { title: "Guruhlar", href: "/admin/groups", icon: Users },
    { title: "Fanlar", href: "/admin/subjects", icon: BookOpen },
    { title: "Imtihonlar", href: "/admin/exams", icon: ClipboardList },
    { title: "Testlar", href: "/admin/tests", icon: CheckSquare },
    { title: "Foydalanuvchilar", href: "/admin/users", icon: Shield },
    { title: "Amallar tarixi", href: "/admin/audit", icon: History },
    { title: "Profil", href: "/profile", icon: User },
  ],
  admin: [
    { title: "Bosh sahifa", href: "/admin", icon: LayoutDashboard },
    { title: "O'quvchilar", href: "/admin/students", icon: Users },
    { title: "O'qituvchilar", href: "/admin/teachers", icon: UserSquare },
    { title: "Ota-onalar", href: "/admin/parents", icon: Users },
    { title: "Guruhlar", href: "/admin/groups", icon: Users },
    { title: "Fanlar", href: "/admin/subjects", icon: BookOpen },
    { title: "To'lovlar", href: "/admin/payments", icon: CreditCard },
    { title: "Imtihonlar", href: "/admin/exams", icon: ClipboardList },
    { title: "Testlar", href: "/admin/tests", icon: CheckSquare },
    { title: "Ota-onalar majlisi", href: "/admin/meetings", icon: Calendar },
    { title: "Shikoyatlar", href: "/admin/complaints", icon: MessageSquare },
    { title: "Kurslar", href: "/admin/courses", icon: BookOpen },
    { title: "Foydalanuvchilar", href: "/admin/users", icon: Shield },
    { title: "Amallar tarixi", href: "/admin/audit", icon: History },
    { title: "Profil", href: "/profile", icon: User },
  ],
  teacher: [
    { title: "Bosh sahifa", href: "/teacher", icon: LayoutDashboard },
    { title: "Mening guruhlarim", href: "/teacher/groups", icon: Users },
    { title: "Davomat", href: "/teacher/attendance", icon: Calendar },
    { title: "Testlar", href: "/teacher/tests", icon: CheckSquare },
    { title: "Uyga vazifalar", href: "/teacher/homework", icon: BookMarked },
    { title: "Imtihonlar", href: "/teacher/exams", icon: ClipboardList },
    { title: "Baholar", href: "/teacher/grades", icon: Award },
    { title: "Chat", href: "/teacher/chat", icon: MessageSquare },
    { title: "Guruh chati", href: "/teacher/group-chat", icon: Users },
    { title: "Shikoyatlar", href: "/teacher/complaints", icon: MessageSquare },
    { title: "Ota-onalar majlisi", href: "/teacher/meetings", icon: Calendar },
    { title: "Profil", href: "/profile", icon: User },
  ],
  parent: [
    { title: "Bosh sahifa", href: "/parent", icon: LayoutDashboard },
    { title: "Profil", href: "/profile", icon: User },
  ],
  receptionist: [
    { title: "Bosh sahifa", href: "/receptionist", icon: LayoutDashboard },
    { title: "O'quvchilar", href: "/receptionist/students", icon: Users },
    { title: "Guruhlar", href: "/receptionist/groups", icon: Users },
    { title: "To'lovlar", href: "/receptionist/payments", icon: CreditCard },
    { title: "Profil", href: "/profile", icon: User },
  ],
};

// Student navigation with grouped sections matching INTERNO layout
const studentNavTop = [
  { title: "Bosh sahifa", href: "/student", icon: LayoutDashboard },
];

const studentNavGroups = [
  {
    label: "O'qish",
    items: [
      { title: "Mening kursim", href: "/student/courses", icon: BookOpen },
      { title: "Vazifalar", href: "/student/homework", icon: BookMarked },
      { title: "Yutuqlar", href: "/student/achievements", icon: Trophy },
      { title: "LMS", href: "/student/lms", icon: Monitor },
      { title: "Testlar", href: "/student/tests", icon: CheckSquare },
      { title: "Imtihonlar", href: "/student/exams", icon: ClipboardList },
      { title: "Baholar", href: "/student/grades", icon: Award },
    ],
  },
  {
    label: "Ma'lumot",
    items: [
      { title: "To'lov", href: "/student/payment", icon: CreditCard },
      { title: "Davomat", href: "/student/attendance", icon: Calendar },
      { title: "Dars jadvali", href: "/student/schedule", icon: CalendarDays },
      { title: "Chat", href: "/student/chat", icon: MessageSquare },
      { title: "Guruh chati", href: "/student/group-chat", icon: Users },
      { title: "E'lonlar", href: "/student/announcements", icon: Newspaper },
    ],
  },
];

function CollapsibleNavGroup({
  label,
  items,
  location,
}: {
  label: string;
  items: { title: string; href: string; icon: React.ElementType }[];
  location: string;
}) {
  const hasActive = items.some(
    (item) => location === item.href || location.startsWith(item.href + "/")
  );
  const [open, setOpen] = useState(hasActive);

  return (
    <div className="mb-1">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded-md transition-colors",
          "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
        )}
      >
        <span>{label}</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
      </button>
      {open && (
        <SidebarMenu className="mt-0.5">
          {items.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton
                asChild
                isActive={
                  location === item.href ||
                  location.startsWith(item.href + "/")
                }
                tooltip={item.title}
              >
                <Link href={item.href}>
                  <item.icon className="h-4 w-4" />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      )}
    </div>
  );
}

function NotificationsMenu() {
  const { data: unreadCount } = useGetUnreadNotificationCount();
  const { data: notifications } = useListNotifications();
  const markRead = useMarkNotificationRead();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount && unreadCount.count > 0 && (
            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] text-destructive-foreground">
              {unreadCount.count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(20rem,calc(100vw-2rem))] p-0" align="end">
        <div className="flex items-center justify-between p-4 border-b">
          <h4 className="font-semibold">Bildirishnomalar</h4>
        </div>
        <ScrollArea className="h-80">
          {notifications && notifications.length > 0 ? (
            <div className="flex flex-col">
              {notifications.map((notif) => (
                <div 
                  key={notif.id} 
                  className={`p-4 border-b last:border-b-0 cursor-pointer hover:bg-muted/50 transition-colors ${!notif.isRead ? 'bg-muted/20' : ''}`}
                  onClick={() => {
                    if (!notif.isRead) markRead.mutate({ id: notif.id });
                  }}
                >
                  <div className="flex justify-between items-start gap-2">
                    <h5 className="font-medium text-sm">{notif.title}</h5>
                    {!notif.isRead && <span className="h-2 w-2 bg-primary rounded-full shrink-0 mt-1.5" />}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{notif.message}</p>
                  <span className="text-xs text-muted-foreground mt-2 block">
                    {format(new Date(notif.createdAt), "dd.MM.yyyy HH:mm")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              Bildirishnomalar yo'q.
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const logout = useLogout();
  const { setQueryUser } = useAuth();
  const [, setLocation] = useLocation();

  if (!user) return <>{children}</>;

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        setQueryUser(null);
        setLocation('/login');
      }
    });
  };

  const isStudent = user.role === "student";
  const navItems = roleNavigation[user.role as keyof typeof roleNavigation] || [];

  return (
    <SidebarProvider>
      <div className="flex min-h-[100dvh] w-full bg-muted/20 app-bg-pattern">
        <Sidebar className="border-r bg-card">
          <SidebarHeader className="p-4 pt-[max(1rem,env(safe-area-inset-top))] border-b">
            <Link href={`/${user.role}`} className="flex items-center gap-2 px-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-serif font-bold text-xl">
                E
              </div>
              <span className="font-serif font-bold text-lg tracking-tight text-foreground">EduPro</span>
            </Link>
          </SidebarHeader>
          <SidebarContent className="px-2 py-2">
            {isStudent ? (
              <>
                {/* Top-level: Dashboard */}
                <SidebarMenu className="mb-2">
                  {studentNavTop.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={location === item.href}
                        tooltip={item.title}
                      >
                        <Link href={item.href}>
                          <item.icon className="h-4 w-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>

                {/* Grouped sections */}
                {studentNavGroups.map((group) => (
                  <CollapsibleNavGroup
                    key={group.label}
                    label={group.label}
                    items={group.items}
                    location={location}
                  />
                ))}

                {/* Profile */}
                <SidebarMenu className="mt-1">
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={location === "/profile"}
                      tooltip="Profil"
                    >
                      <Link href="/profile">
                        <User className="h-4 w-4" />
                        <span>Profil</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </>
            ) : (
              <SidebarGroup>
                <SidebarGroupLabel>Menyu</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {navItems.map((item) => (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton 
                          asChild 
                          isActive={location === item.href || location.startsWith(item.href + '/')}
                          tooltip={item.title}
                        >
                          <Link href={item.href}>
                            <item.icon className="h-4 w-4" />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
          </SidebarContent>
          <SidebarFooter className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="w-full justify-start gap-2 px-2 h-auto py-2">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={user.photoUrl || undefined} />
                    <AvatarFallback className="bg-primary/10 text-primary">{user.firstName?.[0]}{user.lastName?.[0]}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col items-start text-sm overflow-hidden">
                    <span className="font-medium truncate w-full">{user.firstName} {user.lastName}</span>
                    <span className="text-xs text-muted-foreground">{roleLabels[user.role] || user.role}</span>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:bg-destructive/10">
                  <LogOut className="mr-2 h-4 w-4" />
                  Chiqish
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="min-h-14 flex items-center justify-between border-b bg-card/80 backdrop-blur-md px-3 md:px-6 pt-[env(safe-area-inset-top)] sticky top-0 z-10 shrink-0">
            <div className="flex items-center gap-4">
              <SidebarTrigger />
            </div>
            <div className="flex items-center gap-1">
              <InstallAppHeaderButton />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label="Mavzuni o'zgartirish"
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </Button>
              <NotificationsMenu />
            </div>
          </header>
          <div className="flex-1 overflow-auto p-4 md:p-6 lg:p-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="max-w-6xl mx-auto h-full min-w-0">
              {children}
            </div>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
