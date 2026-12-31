"use client";

import { useEffect, useState } from "react";
import { BUCKETS } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";

/** A link to the applicant's own uploaded proof, which only they and admins can open. */
export function ViewProof({ path }: { path: string }) {
  const [link, setLink] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    let current = true;
    void createClient()
      .storage.from(BUCKETS.ownerDocuments)
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => {
        if (current && data) setLink({ path, url: data.signedUrl });
      });
    return () => {
      current = false;
    };
  }, [path]);

  if (link?.path !== path) return null;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
    >
      View file
    </a>
  );
}
