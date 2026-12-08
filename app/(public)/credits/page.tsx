import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { PHOTOS } from "@/lib/photos";

export const metadata: Metadata = { title: "Photo credits" };

export default function CreditsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Photo credits</h1>
      <p className="text-muted">
        Photos on our home page come from{" "}
        <a href="https://unsplash.com/?utm_source=alaminos_pikol&utm_medium=referral" className="font-medium text-primary underline-offset-2 hover:underline">
          Unsplash
        </a>
        . Thank you to these photographers.
      </p>
      <Card>
        <ul className="divide-y divide-border">
          {Object.values(PHOTOS).map((p) => (
            <li key={p.src} className="py-3 text-sm">
              <a href={p.unsplashUrl} className="font-medium hover:text-primary">
                {p.alt}
              </a>
              <span className="text-muted">
                {" "}
                by{" "}
                <a href={p.photographerUrl} className="underline-offset-2 hover:underline">
                  {p.photographer}
                </a>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
