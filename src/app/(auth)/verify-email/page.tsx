"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseClientOrNull } from "@/lib/supabase/client";
import { useRouter, useSearchParams } from "next/navigation";
import Card, { CardContent } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { WarningIcon, WavyCheckIcon } from "@/components/shared/icons";

const VERIFIED_MESSAGE =
  "Your email has been verified successfully! You can now use Focusly.";
const REDIRECT_DELAY_MS = 3000;

function VerifyEmailContent() {
  const [status, setStatus] = useState<"checking" | "verified" | "failed">(
    "checking",
  );
  const [message, setMessage] = useState("Verification in progress...");
  const [isSending, setIsSending] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  // Supabase only adds it once the email is confirmed
  const code = searchParams.get("code");
  const [email, setEmail] = useState(searchParams.get("email") ?? "");

  useEffect(() => {
    const isVerified = async (): Promise<boolean> => {
      const supabase = getSupabaseClientOrNull();
      if (!supabase) throw new Error("Supabase is not configured.");

      if (token_hash && type) {
        const { data, error } = await supabase.auth.verifyOtp({
          type: type as EmailOtpType,
          token_hash,
        });
        if (error) throw error;
        return Boolean(data.session || data.user);
      }

      // The link may open in another browser than the one of the sign-up: the
      // email is confirmed there too, only without a session
      if (code) return true;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      return Boolean(session?.user?.email_confirmed_at);
    };

    isVerified()
      .then((verified) => {
        setStatus(verified ? "verified" : "failed");
        setMessage(
          verified
            ? VERIFIED_MESSAGE
            : "This link has expired or was already used. Enter your email to receive a new one.",
        );
      })
      .catch((error: unknown) => {
        console.error("Verification error:", error);
        setStatus("failed");
        setMessage(
          error instanceof Error
            ? error.message
            : "Error verifying email. The link may have expired or is invalid.",
        );
      });
  }, [token_hash, type, code]);

  // Opens the app when the link also signed the user in
  const handleContinue = useCallback(async () => {
    const { data } = (await getSupabaseClientOrNull()?.auth.getSession()) ?? {};
    router.push(data?.session ? ROUTES.HOME : ROUTES.SIGN_IN);
  }, [router]);

  useEffect(() => {
    if (status !== "verified") return;
    const timer = setTimeout(handleContinue, REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [status, handleContinue]);

  const handleResend = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    try {
      const supabase = getSupabaseClientOrNull();
      if (!supabase) {
        setMessage("Supabase is not configured.");
        return;
      }

      const baseUrl = window.location.origin;
      const emailRedirectTo = new URL(ROUTES.VERIFY_EMAIL, baseUrl).toString();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo,
        },
      });

      if (error) throw error;
      setMessage("A new verification email has been sent!");
    } catch {
      setMessage("Error sending email. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const titles = {
    checking: "Email Verification...",
    verified: "Email Verified!",
    failed: "Email Not Verified",
  };

  return (
    <Card variant="none">
      <CardContent className="text-center">
        <div
          className={`text-4xl flex justify-center mb-4 ${status === "verified" ? "text-green-500" : "text-yellow-500"}`}
        >
          {status === "checking" && <MyLoader label="" />}
          {status === "verified" && <WavyCheckIcon />}
          {status === "failed" && <WarningIcon />}
        </div>
        <h2 className="text-2xl font-semibold mb-2 text-foreground">
          {titles[status]}
        </h2>
        <p className="text-muted-foreground mb-6">{message}</p>
        {status === "verified" && (
          <Button onClick={handleContinue}>Continue</Button>
        )}
        {status === "failed" && (
          <form onSubmit={handleResend} className="space-y-4">
            <Input
              type="email"
              aria-label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              noBorder={true}
              placeholder="your@email.com"
              className="placeholder:text-sm placeholder:text-text-subtle"
            />
            <Button type="submit" disabled={isSending} className="w-full">
              {isSending ? <MyLoader label="Sending" /> : "Resend Email"}
            </Button>
            <Link
              href={ROUTES.SIGN_IN}
              className="block text-sm text-primary hover:underline"
            >
              Back to Sign In
            </Link>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmail() {
  return (
    <Suspense
      fallback={
        <Card variant="none">
          <CardContent className="text-center">
            <MyLoader label="Verifying your email" />
          </CardContent>
        </Card>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
