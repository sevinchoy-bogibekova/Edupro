import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Shield, KeyRound, Users, Clock, Pencil, Plus, Ban, CheckCircle2, LogOut } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";

// Foydalanuvchi API uchun to'g'ridan-to'g'ri fetch
const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function apiFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

type UserRecord = {
  id: number;
  username: string;
  role: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  lastLogin: string | null;
  isActive: boolean | null;
  centerId: number | null;
  centerName: string | null;
};

type CenterOption = { id: number; name: string; isActive: boolean };

const roleLabels: Record<string, string> = {
  owner: "Sayt egasi",
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

const roleBadgeClass: Record<string, string> = {
  owner: "bg-amber-100 text-amber-700 border-amber-200",
  admin: "bg-red-100 text-red-700 border-red-200",
  teacher: "bg-blue-100 text-blue-700 border-blue-200",
  student: "bg-green-100 text-green-700 border-green-200",
  parent: "bg-orange-100 text-orange-700 border-orange-200",
  receptionist: "bg-violet-100 text-violet-700 border-violet-200",
};

const emptyCreateForm = {
  firstName: "", lastName: "", username: "", password: "",
  role: "receptionist", phone: "", centerId: "",
};

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const myId = user?.id;
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [search, setSearch] = useState("");
  const [centerFilter, setCenterFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ ...emptyCreateForm });
  const [generatedCredentials, setGeneratedCredentials] = useState<{
    username: string; password: string;
  } | null>(null);

  const { data: centers = [] } = useQuery<CenterOption[]>({
    queryKey: ["owner-centers"],
    queryFn: () => apiFetch("/api/owner/centers"),
    enabled: isOwner,
  });

  const { data: users = [], isLoading } = useQuery<UserRecord[]>({
    queryKey: ["admin-users"],
    queryFn: () => apiFetch("/api/users"),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, newPassword }: { id: number; newPassword: string }) =>
      apiFetch(`/api/users/${id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: "✅ Parol muvaffaqiyatli yangilandi" });
      setResetTarget(null);
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err: Error) => {
      toast({ title: "Xatolik", description: err.message, variant: "destructive" });
    },
  });

  const updateUsernameMutation = useMutation({
    mutationFn: ({ id, username }: { id: number; username: string }) =>
      apiFetch(`/api/users/${id}/username`, {
        method: "PATCH",
        body: JSON.stringify({ username }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: "✅ Login muvaffaqiyatli yangilandi" });
    },
    onError: (err: Error) => {
      toast({ title: "Xatolik", description: err.message, variant: "destructive" });
    },
  });

  const updateCenterMutation = useMutation({
    mutationFn: ({ id, centerId }: { id: number; centerId: number | null }) =>
      apiFetch(`/api/users/${id}/center`, {
        method: "PATCH",
        body: JSON.stringify({ centerId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: "Markaz yangilandi" });
    },
    onError: (err: Error) =>
      toast({ title: "Xatolik", description: err.message, variant: "destructive" }),
  });

  const activeMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      apiFetch(`/api/users/${id}/active`, {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({
        title: vars.isActive ? "Hisob faollashtirildi" : "Hisob bloklandi",
        description: vars.isActive ? undefined : "Foydalanuvchi barcha qurilmalardan chiqarildi.",
      });
    },
    onError: (err: Error) =>
      toast({ title: "Xatolik", description: err.message, variant: "destructive" }),
  });

  const forceLogoutMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/users/${id}/logout-all`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: (data: { removedSessions?: number }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({
        title: "Barcha qurilmalardan chiqarildi",
        description: `${data?.removedSessions ?? 0} ta sessiya o'chirildi.`,
      });
    },
    onError: (err: Error) =>
      toast({ title: "Xatolik", description: err.message, variant: "destructive" }),
  });

  const createUserMutation = useMutation({
    mutationFn: () => apiFetch("/api/users", {
      method: "POST",
      body: JSON.stringify({
        ...createForm,
        centerId: createForm.centerId ? Number(createForm.centerId) : null,
      }),
    }),
    onSuccess: (created: { username?: string; generatedPassword?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: "✅ Foydalanuvchi yaratildi" });
      if (created?.generatedPassword) {
        setGeneratedCredentials({
          username: created.username || "",
          password: created.generatedPassword,
        });
      }
      setCreateOpen(false);
      setCreateForm({ ...emptyCreateForm });
    },
    onError: (err: Error) => toast({ title: "Xatolik", description: err.message, variant: "destructive" }),
  });

  const handleReset = () => {
    if (!resetTarget) return;

    const usernameChanged = newUsername.trim() && newUsername.trim() !== resetTarget.username;
    const passwordChanged = newPassword.length > 0 || confirmPassword.length > 0;

    if (!usernameChanged && !passwordChanged) {
      toast({ title: "Xatolik", description: "Loginni yoki parolni o'zgartiring", variant: "destructive" });
      return;
    }
    if (usernameChanged && newUsername.trim().length < 3) {
      toast({ title: "Xatolik", description: "Login kamida 3 belgidan iborat bo'lishi kerak", variant: "destructive" });
      return;
    }
    if (passwordChanged) {
      if (!newPassword || newPassword.length < 8) {
        toast({ title: "Xatolik", description: "Parol kamida 8 belgidan iborat bo'lishi kerak", variant: "destructive" });
        return;
      }
      if (newPassword !== confirmPassword) {
        toast({ title: "Xatolik", description: "Parollar mos kelmadi", variant: "destructive" });
        return;
      }
    }

    if (usernameChanged) {
      updateUsernameMutation.mutate({ id: resetTarget.id, username: newUsername.trim() });
    }
    if (passwordChanged) {
      resetPasswordMutation.mutate({ id: resetTarget.id, newPassword });
    } else {
      setResetTarget(null);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    if (centerFilter !== "all") {
      if (centerFilter === "none" && u.centerId !== null) return false;
      if (centerFilter !== "none" && String(u.centerId) !== centerFilter) return false;
    }
    return (
      !q ||
      u.username.toLowerCase().includes(q) ||
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      (u.centerName || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Foydalanuvchilar boshqaruvi</h1>
          <p className="text-muted-foreground mt-1">Barcha hisoblar, loginlar va parollarni boshqaring.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right text-sm text-muted-foreground">
            <div className="font-medium text-foreground">{users.length} ta hisob</div>
            <div>Tizimda ro'yxatdan o'tgan</div>
          </div>
          <Button className="gap-2" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Foydalanuvchi qo'shish</Button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(roleLabels).map(([role, label]) => (
          <Card key={role} className="border-0 shadow-sm bg-gradient-to-br from-white to-slate-50">
            <CardContent className="pt-4 pb-4">
              <div className="text-2xl font-bold text-slate-800">
                {users.filter((u) => u.role === role).length}
              </div>
              <div className="text-sm text-muted-foreground">{label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Login ma'lumotlari
            </CardTitle>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {isOwner && (
                <select
                  className="flex h-10 w-full rounded-md border bg-background px-3 text-sm sm:w-48"
                  value={centerFilter}
                  onChange={(e) => setCenterFilter(e.target.value)}
                >
                  <option value="all">Barcha markazlar</option>
                  <option value="none">Markazsiz</option>
                  {centers.map((c) => (
                    <option key={c.id} value={String(c.id)}>{c.name}</option>
                  ))}
                </select>
              )}
              <Input
                placeholder="Qidirish..."
                className="w-full sm:w-64"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ism Familiya</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Markaz</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead>Oxirgi kirish</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <div className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" />
                        Yuklanmoqda...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      Foydalanuvchi topilmadi
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="font-medium flex items-center gap-2 flex-wrap">
                          <span>{user.firstName} {user.lastName}</span>
                          {user.isActive === false && (
                            <Badge variant="destructive" className="text-[10px]">Bloklangan</Badge>
                          )}
                        </div>
                        {user.phone && (
                          <div className="text-xs text-muted-foreground">{user.phone}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className={`text-xs font-semibold px-2 py-1 rounded-full border ${roleBadgeClass[user.role] || "bg-gray-100 text-gray-700"}`}>
                          {roleLabels[user.role] || user.role}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {isOwner && user.role !== "owner" ? (
                          <select
                            className="h-8 w-[150px] rounded-md border bg-background px-2 text-xs"
                            value={user.centerId ? String(user.centerId) : "none"}
                            disabled={updateCenterMutation.isPending}
                            onChange={(e) =>
                              updateCenterMutation.mutate({
                                id: user.id,
                                centerId: e.target.value === "none" ? null : Number(e.target.value),
                              })
                            }
                          >
                            <option value="none">Markazsiz</option>
                            {centers.map((c) => (
                              <option key={c.id} value={String(c.id)}>{c.name}</option>
                            ))}
                          </select>
                        ) : (
                          user.centerName || "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <code className="text-sm bg-muted px-2 py-0.5 rounded font-mono">
                          {user.username}
                        </code>
                      </TableCell>
                      <TableCell>
                        {user.lastLogin ? (
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {format(new Date(user.lastLogin), "dd.MM.yyyy HH:mm")}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Hech qachon kirmagan</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 text-xs"
                            onClick={() => {
                              setResetTarget(user);
                              setNewUsername(user.username);
                              setNewPassword("");
                              setConfirmPassword("");
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Login/parolni tahrirlash
                          </Button>
                          {user.role !== "owner" && user.id !== myId && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className={
                                  "gap-1.5 text-xs " +
                                  (user.isActive === false
                                    ? "text-emerald-600"
                                    : "text-destructive")
                                }
                                disabled={activeMutation.isPending}
                                onClick={() => {
                                  const next = user.isActive === false;
                                  if (
                                    next ||
                                    confirm(
                                      `${user.username} hisobi bloklansinmi? Foydalanuvchi barcha qurilmalardan chiqariladi.`,
                                    )
                                  ) {
                                    activeMutation.mutate({ id: user.id, isActive: next });
                                  }
                                }}
                              >
                                {user.isActive === false ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <Ban className="h-3.5 w-3.5" />
                                )}
                                {user.isActive === false ? "Blokdan chiqarish" : "Bloklash"}
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5 text-xs"
                                disabled={forceLogoutMutation.isPending}
                                onClick={() => {
                                  if (
                                    confirm(
                                      `${user.username} barcha qurilmalardan chiqarilsinmi?`,
                                    )
                                  ) {
                                    forceLogoutMutation.mutate(user.id);
                                  }
                                }}
                              >
                                <LogOut className="h-3.5 w-3.5" />
                                Chiqarish
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Yangi foydalanuvchi */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Yangi foydalanuvchi</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Ismi</Label><Input value={createForm.firstName} onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })} /></div>
              <div className="space-y-2"><Label>Familiyasi</Label><Input value={createForm.lastName} onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Login</Label><Input value={createForm.username} onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })} placeholder="Avtomatik" /></div>
              <div className="space-y-2"><Label>Parol</Label><Input type="text" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Avtomatik" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Rol</Label>
                <select className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}>
                  <option value="receptionist">Qabulxona</option>
                  <option value="teacher">O'qituvchi</option>
                  <option value="parent">Ota-ona</option>
                  <option value="student">O'quvchi</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Markaz</Label>
                {isOwner ? (
                  <select
                    className="flex h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={createForm.centerId}
                    onChange={(e) => setCreateForm({ ...createForm, centerId: e.target.value })}
                  >
                    <option value="">Tanlang...</option>
                    {centers.map((c) => (
                      <option key={c.id} value={String(c.id)}>{c.name}</option>
                    ))}
                  </select>
                ) : (
                  <div className="flex h-10 items-center rounded-md border bg-muted px-3 text-sm text-muted-foreground">
                    Joriy markaz
                  </div>
                )}
              </div>
            </div>
            <div className="space-y-2"><Label>Telefon</Label><Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} /></div>
            <p className="text-xs text-muted-foreground">
              Login barcha rollar bo'yicha noyob bo'lishi shart. Login yoki parol
              bo'sh qoldirilsa, tizim avtomatik yaratadi va bir marta ko'rsatadi.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Bekor qilish</Button>
            <Button
              disabled={createUserMutation.isPending}
              onClick={() => {
                if (!createForm.firstName.trim() || !createForm.lastName.trim()) {
                  toast({ title: "Xatolik", description: "Ism va familiya majburiy", variant: "destructive" });
                  return;
                }
                if (createForm.password && createForm.password.length < 8) {
                  toast({ title: "Xatolik", description: "Parol kamida 8 belgi", variant: "destructive" });
                  return;
                }
                if (isOwner && createForm.role === "admin" && !createForm.centerId) {
                  toast({ title: "Xatolik", description: "Administrator uchun markazni tanlang", variant: "destructive" });
                  return;
                }
                createUserMutation.mutate();
              }}
            >
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yaratilgan login/parol */}
      <Dialog open={!!generatedCredentials} onOpenChange={(open) => !open && setGeneratedCredentials(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Kirish ma'lumotlari
            </DialogTitle>
          </DialogHeader>
          {generatedCredentials && (
            <div className="space-y-2 rounded-lg border bg-muted/50 p-4 text-sm">
              <div>
                <span className="text-muted-foreground">Login: </span>
                <code className="font-mono font-semibold">{generatedCredentials.username}</code>
              </div>
              <div>
                <span className="text-muted-foreground">Parol: </span>
                <code className="font-mono font-semibold">{generatedCredentials.password}</code>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setGeneratedCredentials(null)}>Yopish</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetTarget} onOpenChange={(open) => !open && setResetTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Login va parolni tahrirlash
            </DialogTitle>
          </DialogHeader>
          {resetTarget && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted p-3 text-sm">
                <div className="font-medium">{resetTarget.firstName} {resetTarget.lastName}</div>
                <div className="text-muted-foreground">
                  Joriy login: <code className="font-mono">{resetTarget.username}</code> · {roleLabels[resetTarget.role]}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-username">Login</Label>
                <Input
                  id="edit-username"
                  placeholder="Foydalanuvchi nomi"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="new-password">Yangi parol</Label>
                  <Input
                    id="new-password"
                    type="password"
                    placeholder="Kamida 8 belgi"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Tasdiqlash</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    placeholder="Parolni qayta kiriting"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Parol maydonlarini bo'sh qoldirsangiz, faqat login o'zgaradi.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetTarget(null)}>Bekor qilish</Button>
            <Button
              onClick={handleReset}
              disabled={resetPasswordMutation.isPending || updateUsernameMutation.isPending}
              className="gap-2"
            >
              {(resetPasswordMutation.isPending || updateUsernameMutation.isPending) ? (
                <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
