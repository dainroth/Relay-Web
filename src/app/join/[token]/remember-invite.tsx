"use client";

import { useEffect } from "react";
import { PENDING_INVITE } from "../../(app)/join-form";

// Keeps the token in this browser so the home page has it ready after sign-up.
export function RememberInvite({ token }: { token: string }) {
  useEffect(() => localStorage.setItem(PENDING_INVITE, token), [token]);
  return null;
}
