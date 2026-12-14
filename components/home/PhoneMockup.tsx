import Image from "next/image";
// To change what the phone shows, overwrite this file (portrait, about 390×844).
import screen from "@/public/images/phone-screen.png";

/** A phone, drawn in CSS, showing one screenshot, over a soft green shape. */
export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[18rem] sm:max-w-[19rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-40 h-[26rem] w-[30rem] rounded-[45%_55%_40%_60%] bg-accent/50"
      />
      <div className="relative rotate-3 rounded-[3rem] bg-text p-2.5 shadow-2xl shadow-primary-deep/30 ring-2 ring-muted/40">
        <div className="relative aspect-[390/844] overflow-hidden rounded-[2.4rem] bg-surface">
          <Image
            src={screen}
            alt="The Alaminos Pikol app listing courts to book"
            fill
            sizes="(min-width: 640px) 19rem, 18rem"
            className="object-cover object-top"
          />
          <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-text" />
        </div>
      </div>
    </div>
  );
}
