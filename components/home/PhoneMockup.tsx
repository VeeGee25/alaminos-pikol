import Image from "next/image";
// To change what the phone shows, overwrite this file (portrait, about 390×844).
import screen from "@/public/images/phone-screen.png";

/** Side buttons: volume on the left, power on the right. */
const BUTTONS = ["-left-[3px] top-28 h-10", "-left-[3px] top-44 h-14", "-right-[3px] top-36 h-20"];

/** A phone, drawn in CSS, showing one screenshot. */
export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[17rem] rotate-6 sm:max-w-[19rem]">
      {BUTTONS.map((position) => (
        <span key={position} aria-hidden="true" className={`absolute w-1 rounded-sm bg-closed ${position}`} />
      ))}
      {/* Metal edge, then the black bezel, then the screen. */}
      <div className="relative rounded-[3.1rem] bg-gradient-to-br from-closed-soft via-closed to-closed-soft p-[3px] shadow-[-18px_30px_60px] shadow-primary-deep/30">
        <div className="rounded-[2.95rem] bg-black p-2">
          <div className="relative aspect-[390/844] overflow-hidden rounded-[2.45rem] bg-white">
            <Image
              src={screen}
              alt="The Alaminos Pikol app listing courts to book"
              fill
              sizes="(min-width: 640px) 19rem, 17rem"
              className="object-cover object-top"
            />
            <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
          </div>
        </div>
      </div>
    </div>
  );
}
