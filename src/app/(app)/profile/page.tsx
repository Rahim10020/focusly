/**
 * @fileoverview User profile page for the Focusly application.
 * Displays user information, avatar, stats, activity overview,
 * and domain distribution with profile editing capabilities.
 */

"use client";

import { useState } from "react";
import { useSession } from "@/hooks/useAuth";
import { redirect } from "next/navigation";
import { ProfileHeader } from "@/app/(app)/profile/_components/ProfileHeader";
import { ProfileStatsGrid } from "@/app/(app)/profile/_components/ProfileStatsGrid";
import { ActivityOverview } from "@/app/(app)/profile/_components/ActivityOverview";
import { DomainDistribution } from "@/app/(app)/profile/_components/DomainDistribution";
import { getSupabaseClientOrNull } from "@/lib/supabase/client";
import {
  useStatsContext,
  useTasksContext,
} from "@/components/providers/AppDataProvider";
import {
  formatHoursMinutesFromSeconds,
  getDomainDistribution,
  getTaskCompletionStats,
} from "@/lib/domain/services/StatsCalculationService";
import {
  compressImage,
  isValidImageFile,
  formatFileSize,
} from "@/lib/utils/imageCompression";
import { MyLoader } from "@/components/shared/MyLoader";
import { ROUTES } from "@/constants";
import { useAppToast } from "@/hooks/useAppToast";

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const { actionSuccess, validationError, actionError, infoMessage } =
    useAppToast();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { tasks } = useTasksContext();
  const { stats } = useStatsContext();

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading" />
      </div>
    );
  }

  if (!session) {
    redirect(ROUTES.SIGN_IN);
  }

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!isValidImageFile(file)) {
        validationError(
          "Please select a valid image file (JPEG, PNG, WebP, or GIF).",
        );
        return;
      }

      const fileSizeMB = file.size / 1024 / 1024;
      if (fileSizeMB > 10) {
        validationError("Please select an image smaller than 10MB.");
        return;
      }

      try {
        const compressedFile = await compressImage(file, {
          maxWidthOrHeight: 400,
          maxSizeMB: 0.5,
          quality: 0.8,
        });

        console.log(`Original size: ${formatFileSize(file.size)}`);
        console.log(`Compressed size: ${formatFileSize(compressedFile.size)}`);

        setImageFile(compressedFile);
        const reader = new FileReader();
        reader.onload = (e) => {
          setImagePreview(e.target?.result as string);
        };
        reader.readAsDataURL(compressedFile);
      } catch (error) {
        console.error("Error compressing image:", error);
        actionError(
          error,
          "Failed to process image. Please try another image.",
        );
      }
    }
  };

  const handleEdit = () => {
    setName(session.user.name || "");
    setEmail(session.user.email || "");
    setIsEditing(true);
  };

  const handleSave = async () => {
    const newName = name.trim();
    const newEmail = email.trim();
    if (!newName || !newEmail) {
      validationError("Please fill in your name and email.");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = getSupabaseClientOrNull();
      if (!supabase) {
        actionError("Supabase is not configured.");
        return;
      }

      let imageUrl = session.user?.image;

      if (imageFile) {
        const fileExt = "jpg";
        const fileName = `${session.user?.id}_${Date.now()}.${fileExt}`;
        const { error } = await supabase.storage
          .from("avatars")
          .upload(fileName, imageFile);

        if (error) throw error;

        const {
          data: { publicUrl },
        } = supabase.storage.from("avatars").getPublicUrl(fileName);

        imageUrl = publicUrl;
      }

      const emailChanged = newEmail !== session.user?.email;

      if (newName !== session.user?.name || imageUrl !== session.user?.image) {
        // What friends and the leaderboard show
        const { error: profileError } = await supabase
          .from("profiles")
          .update({ username: newName, avatar_url: imageUrl })
          .eq("id", session.user.id);
        if (profileError?.code === "23505") {
          validationError("This name is already taken.");
          return;
        }
        if (profileError) throw profileError;

        const { error } = await supabase.auth.updateUser({
          data: {
            full_name: newName,
            avatar_url: imageUrl,
          },
        });
        if (error) throw error;
      }

      if (emailChanged) {
        const { error } = await supabase.auth.updateUser(
          { email: newEmail },
          {
            emailRedirectTo: `${window.location.origin}/verify-email`,
          },
        );

        if (error) throw error;

        infoMessage(
          `A verification email was sent to ${newEmail}. Please check your inbox to confirm the change.`,
          "Verification Email",
        );
      }

      if (!emailChanged) actionSuccess("Profile updated.");
      setIsEditing(false);
      setImageFile(null);
      setImagePreview(null);
    } catch (error) {
      console.error("Error updating profile:", error);
      actionError(error, "Failed to update profile.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setImageFile(null);
    setImagePreview(null);
  };

  const { completedTasks, completionRate, activeTasks } =
    getTaskCompletionStats(tasks);
  const totalFocusTime = formatHoursMinutesFromSeconds(
    stats?.totalFocusTime || 0,
  );
  const domainDistribution = getDomainDistribution(tasks);

  return (
    <div>
      <ProfileHeader
        isEditing={isEditing}
        name={name}
        email={email}
        imagePreview={imagePreview}
        isLoading={isLoading}
        onNameChange={setName}
        onEmailChange={setEmail}
        onImageChange={handleImageChange}
        onSave={handleSave}
        onCancel={handleCancel}
        onEditToggle={handleEdit}
      />

      <ProfileStatsGrid
        totalSessions={stats?.totalSessions || 0}
        completedTasks={completedTasks}
        totalFocusTime={totalFocusTime}
        currentStreak={stats?.streak || 0}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityOverview
          completionRate={completionRate}
          longestStreak={stats?.longestStreak || 0}
          activeTasks={activeTasks}
        />

        <DomainDistribution domains={domainDistribution} />
      </div>
    </div>
  );
}
