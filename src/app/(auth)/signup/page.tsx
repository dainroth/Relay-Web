import type { Metadata } from "next";
import { AuthShell } from "../ui";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create an account · Relay" };

export default function SignupPage() {
  return (
    <AuthShell
      lead="Review videos together. Decide in"
      highlight="one tap."
      blurb="Upload a batch, leave notes right on the timeline, and get a Telegram ping when it’s your turn."
      badge="Takes 1 minute"
    >
      <SignupForm />
    </AuthShell>
  );
}
