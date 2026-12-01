import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import { Sun, Moon, Monitor, Save, Upload, Trash2 } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { apiGet, apiPut } from "../lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { Avatar } from "../components/ui/avatar";
import { Skeleton } from "../components/ui/skeleton";
import { toast } from "sonner";
import { cn } from "../lib/utils";

const MAX_AVATAR_BYTES = 500 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

interface Profile {
  id: number; userId: string; displayName?: string; avatarUrl?: string; bio?: string; theme: string;
}

export default function Settings() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => apiGet<Profile | null>("/user/profile"),
    enabled: !!user?.id,
  });

  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || "");
      setAvatarUrl(profile.avatarUrl || "");
      setBio(profile.bio || "");
      return;
    }
    // Brand-new accounts have no profile row yet; seed the form from the name
    // captured during sign-up so it is not lost.
    const metaName =
      typeof user?.user_metadata?.display_name === "string" ? user.user_metadata.display_name : "";
    if (metaName) setDisplayName((current) => current || metaName);
  }, [profile, user]);

  const upsertProfile = useMutation({
    mutationFn: (data: { userId: string; displayName?: string; avatarUrl?: string; bio?: string; theme?: string }) => apiPut<Profile>("/user/profile", data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["profile"] }); toast.success("Settings saved"); },
    onError: () => toast.error("Failed to save settings"),
  });

  const handleSave = () => { if (user?.id) upsertProfile.mutate({ userId: user.id, displayName, avatarUrl, bio, theme }); };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      toast.error("Use a PNG, JPG, WebP or GIF image");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error(`That image is ${Math.ceil(file.size / 1024)} KB — the limit is 500 KB`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAvatarUrl(reader.result);
    };
    reader.onerror = () => toast.error("Could not read that image");
    reader.readAsDataURL(file);
  };

  const themes = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Manage your preferences</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Profile Information</CardTitle>
          <CardDescription>Update your personal details</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-20 w-full" /></div>
          ) : (
            <>
              <div className="space-y-2"><Label>Email</Label><Input value={user?.email || ""} disabled /></div>
              <div className="space-y-2"><Label htmlFor="displayName">Display Name</Label><Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your display name" /></div>
              <div className="space-y-2">
                <Label>Avatar</Label>
                <div className="flex items-center gap-4 rounded-lg border border-border/60 bg-background/40 p-3">
                  <Avatar
                    src={avatarUrl || undefined}
                    fallback={displayName || user?.email?.charAt(0) || "U"}
                    className="h-16 w-16 ring-1 ring-border"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        <Upload className="h-4 w-4" /> Upload image
                      </Button>
                      {avatarUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setAvatarUrl("")}
                        >
                          <Trash2 className="h-4 w-4" /> Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      PNG, JPG, WebP or GIF · max 500 KB
                    </p>
                  </div>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </div>
              </div>
              <div className="space-y-2"><Label htmlFor="bio">Bio</Label><Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell us about yourself" /></div>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose your theme preference</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            {themes.map((t) => {
              const Icon = t.icon;
              const active = theme === t.value;
              return (
                <button key={t.value} onClick={() => setTheme(t.value)}
                  className={cn("group flex flex-1 items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium transition-all duration-200 cursor-pointer",
                    active
                      ? "border-foreground/60 bg-foreground/10 text-foreground"
                      : "border-border hover:border-foreground/30 hover:bg-foreground/5")}>
                  <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" /> {t.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-border/60 bg-background/40 p-3">
            <div className="h-8 w-8 rounded-md bg-primary" />
            <div className="h-2 flex-1 rounded-full bg-foreground/20" />
            <div className="h-2 w-10 rounded-full bg-foreground/10" />
          </div>
        </CardContent>
      </Card>
      <Button onClick={handleSave} loading={upsertProfile.isPending} variant="glow" className="w-full">
        <Save className="h-4 w-4" /> Save Changes
      </Button>
    </motion.div>
  );
}
