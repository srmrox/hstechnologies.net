import Image from "next/image";
import { ArrowDown, Square, Circle, Heart } from "lucide-react";
import { Header } from "@/components/layout/header";

const ICON_CLASS = "w-7 h-7 sm:w-9 sm:h-9 xl:w-10 xl:h-10";

/* Entrance animation (tw-animate-css). Only runs when the user allows motion. */
const REVEAL =
  "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:fill-mode-both";

export function HeroSection() {
  return (
    <section className="relative isolate min-h-[100svh] flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_42%] overflow-hidden bg-white dark:bg-[#111318]">
      {/* Decorative backdrop: dot grid + soft brand glows */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 text-black/[0.09] dark:text-white/[0.08] bg-[radial-gradient(currentColor_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_25%_35%,black,transparent)]" />
        <div className="absolute -top-40 -left-40 h-[420px] w-[420px] rounded-full bg-hs-blue/10 dark:bg-hs-blue/25 blur-3xl" />
        <div className="absolute bottom-0 left-[30%] h-[300px] w-[300px] rounded-full bg-hs-red/[0.06] dark:bg-hs-red/10 blur-3xl" />
      </div>

      {/* Content column */}
      <div className="relative z-10 flex flex-col px-[6%] sm:px-[8%] lg:pl-[12vw] lg:pr-10 xl:pr-16 pt-6 lg:pt-8 pb-10 lg:pb-12">
        <Header variant="hero-inline" />

        <div className="flex-1 flex flex-col justify-center pt-10 sm:pt-14 lg:pt-10">
          {/* Tri-colour accent echoing the three vision pillars */}
          <div
            aria-hidden="true"
            className="mb-5 sm:mb-6 flex justify-center lg:justify-start gap-1.5"
          >
            <span className="h-1 w-10 rounded-full bg-hs-blue dark:bg-[#6EA8FF]" />
            <span className="h-1 w-5 rounded-full bg-hs-green" />
            <span className="h-1 w-2.5 rounded-full bg-hs-red dark:bg-[#FF6B5E]" />
          </div>

          <h1 className="mb-5 sm:mb-6 text-center lg:text-left font-slab text-[34px] min-[400px]:text-[38px] sm:text-[52px] lg:text-[50px] xl:text-[64px] 2xl:text-[76px] leading-[1.05] tracking-[-0.01em] text-black dark:text-white">
            <span className="block font-bold">Human-centric</span>
            <span className="block font-extralight dark:text-white/90">
              Digital Solutions
            </span>
          </h1>

          <p
            className={`${REVEAL} mx-auto lg:mx-0 max-w-[620px] text-[15px] sm:text-[17px] xl:text-[19px] font-light leading-[1.7] text-black/70 dark:text-white/65 text-center lg:text-left`}
          >
            We want to solve the world&apos;s problems through technology. By
            merging cross-industry expertise, we aim to bring the cutting edge
            to the masses.
          </p>

          {/* Vision */}
          <div
            className={`${REVEAL} motion-safe:delay-150 mt-9 sm:mt-11 w-full max-w-[620px] mx-auto lg:mx-0`}
          >
            <div className="mb-4 sm:mb-5 flex items-center gap-4">
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-black/15 dark:bg-white/15 lg:hidden"
              />
              <h2 className="font-sans text-[15px] sm:text-[17px] xl:text-[19px] font-bold text-black dark:text-white">
                Our vision is
              </h2>
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-black/15 dark:bg-white/15"
              />
            </div>

            <ul className="grid grid-cols-3 gap-2 sm:gap-4">
              <VisionPillar
                icon={<Square className={ICON_CLASS} strokeWidth={1.8} />}
                label="Simple"
                iconColor="text-hs-blue dark:text-[#6EA8FF]"
                labelColor="text-hs-blue dark:text-[#6EA8FF]"
                bar="bg-hs-blue dark:bg-[#6EA8FF]"
              />
              <VisionPillar
                icon={<Circle className={ICON_CLASS} strokeWidth={1.8} />}
                label="Interoperable"
                iconColor="text-hs-green dark:text-[#3DCB78]"
                labelColor="text-[#1B8746] dark:text-[#3DCB78]"
                bar="bg-hs-green dark:bg-[#3DCB78]"
              />
              <VisionPillar
                icon={<Heart className={ICON_CLASS} strokeWidth={1.8} />}
                label="Convenient"
                iconColor="text-hs-red dark:text-[#FF6B5E]"
                labelColor="text-hs-red dark:text-[#FF6B5E]"
                bar="bg-hs-red dark:bg-[#FF6B5E]"
              />
            </ul>
          </div>

          {/* Contact CTA */}
          <div
            className={`${REVEAL} motion-safe:delay-300 mt-9 sm:mt-11 flex justify-center lg:justify-start`}
          >
            <a
              href="#contact"
              className="group inline-flex items-center gap-3 rounded-full py-1 pl-1 pr-5 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black dark:focus-visible:ring-white focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#111318]"
            >
              <span className="flex items-center justify-center w-11 h-11 rounded-full bg-black dark:bg-white group-hover:bg-hs-red dark:group-hover:bg-hs-red transition-colors duration-300">
                <ArrowDown
                  aria-hidden="true"
                  className="w-5 h-5 text-white dark:text-black dark:group-hover:text-white transition-transform duration-300 motion-safe:group-hover:translate-y-0.5"
                />
              </span>
              <span className="text-[14px] sm:text-[15px] font-medium text-black dark:text-white group-hover:text-hs-red dark:group-hover:text-[#FF6B5E] transition-colors duration-300">
                Contact Us
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* Image panel: slanted edge towards the content */}
      <div className="relative flex-1 lg:flex-none w-full min-h-[240px] sm:min-h-[340px] lg:min-h-0 [clip-path:polygon(0_14%,100%_0,100%_100%,0_100%)] lg:[clip-path:polygon(16%_0,100%_0,100%_100%,0_100%)] bg-[#0b1420]">
        <Image
          src="/images/flowers-hero.png"
          alt="Vibrant succulents"
          fill
          className="object-cover"
          priority
          sizes="(min-width: 1024px) 42vw, 100vw"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent dark:from-[#111318]/70 dark:via-[#111318]/10"
        />
      </div>
    </section>
  );
}

function VisionPillar({
  icon,
  label,
  iconColor,
  labelColor,
  bar,
}: {
  icon: React.ReactNode;
  label: string;
  iconColor: string;
  labelColor: string;
  bar: string;
}) {
  return (
    <li className="relative flex flex-col items-center gap-2 sm:gap-3 overflow-hidden rounded-[10px] border border-black/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-1 py-4 sm:py-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform duration-300 motion-safe:hover:-translate-y-1">
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${bar}`} />
      <span aria-hidden="true" className={iconColor}>
        {icon}
      </span>
      <span
        className={`text-[13px] min-[400px]:text-[14px] sm:text-[16px] xl:text-[18px] font-bold ${labelColor}`}
      >
        {label}
      </span>
    </li>
  );
}
