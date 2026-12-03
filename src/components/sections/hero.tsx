import Image from "next/image";
import { ArrowDown, Square, Circle, Heart } from "lucide-react";
import { Header } from "@/components/layout/header";
import { HeroAsciiLens } from "@/components/sections/hero-ascii-lens";

/* Immersive full-bleed hero: the photo is the whole hero; type sits on it, vision in a glass strip. */

const REVEAL =
  "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:fill-mode-both";

const PILLARS = [
  { label: "Simple", Icon: Square, color: "text-[#8DBBFF]" },
  { label: "Interoperable", Icon: Circle, color: "text-[#4FDB8B]" },
  { label: "Convenient", Icon: Heart, color: "text-[#FF8A7E]" },
] as const;

export function HeroSection() {
  return (
    <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#06090F] text-white">
      {/* Photo + scrims (always dark, so the hero reads the same in both themes) */}
      <div className="absolute inset-0 -z-10">
        <Image
          src="/images/flowers-hero.png"
          alt="Vibrant succulents"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-[#06090F]/60 lg:bg-[#06090F]/10" />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#06090F]/90 via-[#06090F]/50 to-transparent hidden lg:block"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-[#06090F]/15 to-[#06090F]/55"
        />
        {/* Pointer lens showing the photo as ASCII; reads the <Image> above, so keep it in this wrapper */}
        <HeroAsciiLens />
      </div>

      {/* `dark` scope: the shared header/logo use their dark styles on top of the photo */}
      <div className="dark flex flex-1 flex-col px-[6%] sm:px-[5%] lg:px-[8%] pt-6 lg:pt-8">
        <Header variant="hero-inline" />

        <div className="flex flex-1 flex-col justify-end pt-16 pb-10 sm:pb-12 lg:pb-14">
          <h1 className="font-slab text-[42px] min-[400px]:text-[46px] sm:text-[76px] lg:text-[100px] xl:text-[120px] leading-[0.98] tracking-[-0.03em] text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.45)]">
            <span className="block font-bold">Human-centric</span>
            <span className="block font-extralight">Digital Solutions</span>
          </h1>

          <div className="mt-7 sm:mt-9 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <p
              className={`${REVEAL} max-w-[600px] text-[16px] sm:text-[18px] lg:text-[20px] font-light leading-[1.65] text-white/85 [text-shadow:0_1px_12px_rgba(0,0,0,0.6)]`}
            >
              We want to solve the world&apos;s problems through technology. By
              merging cross-industry expertise, we aim to bring the cutting
              edge to the masses.
            </p>

            <a
              href="#contact"
              className={`${REVEAL} motion-safe:delay-150 group inline-flex shrink-0 items-center gap-3 self-start lg:self-auto rounded-full bg-white py-2 pl-6 pr-2 text-[15px] sm:text-[16px] font-medium text-black transition-colors duration-300 hover:bg-hs-red hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090F]`}
            >
              Contact Us
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-white transition-colors duration-300 group-hover:bg-white group-hover:text-hs-red">
                <ArrowDown
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-300 motion-safe:group-hover:translate-y-0.5"
                />
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* Vision strip */}
      <div
        className={`${REVEAL} motion-safe:delay-300 border-t border-white/15 bg-white/[0.06] backdrop-blur-md`}
      >
        <div className="flex flex-col gap-4 px-[6%] sm:px-[5%] lg:px-[8%] py-5 sm:py-6 lg:flex-row lg:items-center lg:gap-12">
          <h2 className="shrink-0 font-sans text-[14px] sm:text-[15px] lg:text-[16px] font-bold text-white">
            Our vision is
          </h2>
          <ul className="grid flex-1 grid-cols-3 divide-x divide-white/15">
            {PILLARS.map(({ label, Icon, color }) => (
              <li
                key={label}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 px-1 text-[13px] min-[400px]:text-[14px] sm:text-[17px] lg:text-[20px] font-bold ${color}`}
              >
                <Icon aria-hidden="true" className="h-5 w-5 sm:h-6 sm:w-6 lg:h-7 lg:w-7" strokeWidth={1.8} />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
