"use client";

import { useEffect } from "react";

/** A half-filled application is kept in this tab, so leaving for a photo doesn't lose it. */
export const draftKey = (userId: string) => `owner-application:${userId}`;

export function ClearDraft({ userId }: { userId: string }) {
  useEffect(() => sessionStorage.removeItem(draftKey(userId)), [userId]);
  return null;
}
