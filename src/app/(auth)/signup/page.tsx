"use client";

import { useState, useEffect } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Card, {
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/Card";
import { ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { ArrowLeftLgIcon, ArrowRightLgIcon } from "@/components/shared/icons";

export default function SignUp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Écouter les changements d'authentification
    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" && session?.user?.email_confirmed_at) {
        // L'email a été vérifié et la session est ouverte
        router.push(ROUTES.HOME);
      }
    });

    // Nettoyer l'écouteur au démontage du composant
    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/verify-email`,
          data: {
            username: username,
          },
        },
      });

      if (error) {
        setError(error.message);
      } else {
        setSuccess(true);
        setSuccessMessage(
          "A verification email has been sent to your email address.",
        );
      }
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <Card variant="none">
        <CardHeader className="mb-8">
          <CardTitle className="text-start text-foreground">
            Registration Successful!
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-text-subtle text-base">
            {successMessage ||
              "A verification email has been sent to your email address."}
          </p>
          <p className="text-base text-text-subtle mb-12">
            Check your inbox and click the link to activate your account.
          </p>
          <div className="mt-4">
            <p className="text-sm text-text-muted">
              Didn&apos;t receive the email?{" "}
              <button
                onClick={async () => {
                  try {
                    setLoading(true);
                    setError("");
                    const supabase = getSupabaseClient();
                    const baseUrl = window.location.origin;
                    const emailRedirectTo = new URL(
                      ROUTES.VERIFY_EMAIL,
                      baseUrl,
                    ).toString();
                    const { error } = await supabase.auth.resend({
                      type: "signup",
                      email,
                      options: {
                        emailRedirectTo,
                      },
                    });
                    if (error) throw error;
                    setSuccessMessage(
                      "A new verification email has been sent!",
                    );
                  } catch {
                    setError("Error sending email. Please try again.");
                  } finally {
                    setLoading(false);
                  }
                }}
                className="text-primary cursor-pointer hover:underline focus:outline-none"
                disabled={loading}
              >
                {loading ? (
                  <MyLoader label="Verifying email" />
                ) : (
                  "Resend Email"
                )}
              </button>
            </p>
            {error && <p className="mt-2 text-sm text-error">{error}</p>}
          </div>
          <div className="mt-6">
            <Button
              variant="primary"
              onClick={() => router.push(ROUTES.SIGN_IN)}
              className=""
            >
              <ArrowLeftLgIcon className="w-5 h-5 animate-arrow-slide" />
              Back to Sign In
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="none">
      <CardHeader className="mb-12">
          <CardTitle className="text-start text-foreground">
            Create Account
          </CardTitle>
          <CardDescription className="mt-2 text-start">
            Join Focusly and start building better focus habits today.
          </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="block text-md font-normal mb-1 text-text-subtle"
            >
              Username
            </label>
            <Input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              noBorder={true}
              placeholder="your username"
              className="placeholder:text-xs placeholder:text-text-subtle"
            />
          </div>
          <div>
            <label
              htmlFor="email"
              className="block text-md font-normal mb-1 text-text-subtle"
            >
              Email
            </label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              noBorder={true}
              placeholder="your@email.com"
              className="placeholder:text-xs placeholder:text-text-subtle"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="block text-md font-normal mb-1 text-text-subtle"
            >
              Password
            </label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              noBorder={true}
              minLength={6}
              placeholder="your password"
              showPasswordToggle
              className="placeholder:text-xs placeholder:text-text-subtle"
            />
          </div>
          {error && (
            <div className="text-error text-sm text-center">{error}</div>
          )}
          <div className="mt-12">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <MyLoader label="Creating account" />
              ) : (
                "Create My Account"
              )}
              <ArrowRightLgIcon className="w-5 h-5 animate-arrow-slide" />
            </Button>
            <div className="mt-4 text-center">
              <p className="text-sm text-text-subtle">
                Already have an account?{" "}
                <Link
                  href={ROUTES.SIGN_IN}
                  className="text-primary hover:underline"
                >
                  Sign In
                </Link>
              </p>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
