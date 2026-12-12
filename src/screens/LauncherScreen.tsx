/*
  Launcher (/): the deployment's front door. Links to the three apps that share this build:
  the guest app (phone), the counter dashboard (staff tablet) and the back office (desktop).
  Plain <a href> so each app boots fresh with its own theme and document title.
*/
import { useEffect } from "react";
import { ArrowRight, LayoutDashboard, MonitorSmartphone, Smartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import logoSrc from "@/assets/allu-movies-logo.svg";

interface AppEntry {
  href: string;
  title: string;
  who: string;
  body: string;
  device: string;
  icon: LucideIcon;
}

const APPS: AppEntry[] = [
  {
    href: "/home",
    title: "Guest app",
    who: "For moviegoers",
    body: "Order interval food from your seat, track it live and collect it with a QR ticket.",
    device: "Best on a phone",
    icon: Smartphone,
  },
  {
    href: "/counter",
    title: "Counter",
    who: "For counter staff",
    body: "A live board of incoming orders. Staff scan tickets, mark orders ready and hand them over.",
    device: "Best on a tablet or desktop",
    icon: MonitorSmartphone,
  },
  {
    href: "/admin",
    title: "Back office",
    who: "For managers",
    body: "Menu, discounts, show timings, recipes and margins, with sales and footfall reports.",
    device: "Best on a desktop",
    icon: LayoutDashboard,
  },
];

export default function LauncherScreen() {
  useEffect(() => {
    document.title = "CineFlow · Allu Cinemas";
  }, []);

  return (
    <main className="min-h-dvh bg-hero text-on-hero">
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-6 py-10 sm:px-10 sm:py-16">
        <header className="flex flex-col gap-5">
          <img src={logoSrc} alt="Allu Cinemas" className="h-8 w-auto self-start" draggable={false} />
          <div className="flex flex-col gap-2">
            <p className="text-overline text-hero-accent">CineFlow</p>
            <h1 className="text-display">Choose an app</h1>
            <p className="text-body max-w-xl text-on-hero-2">
              One build, three surfaces. Each one opens on its own and keeps its own demo data in
              this browser.
            </p>
          </div>
        </header>

        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {APPS.map(({ href, title, who, body, device, icon: Icon }) => (
            <li key={href} className="flex">
              <a
                href={href}
                className="group flex w-full flex-col gap-4 rounded-2xl border border-hero-hairline p-6 transition-colors hover:bg-on-hero/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span className="flex size-11 items-center justify-center rounded-xl border border-hero-hairline text-hero-accent">
                  <Icon size={22} strokeWidth={1.75} aria-hidden />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-overline text-on-hero-2">{who}</span>
                  <span className="text-title-2">{title}</span>
                </span>
                <span className="text-body flex-1 text-on-hero-2">{body}</span>
                <span className="flex items-center justify-between gap-3 border-t border-hero-hairline pt-4">
                  <span className="text-caption text-on-hero-2">{device}</span>
                  <span className="text-label flex items-center gap-1 text-hero-accent">
                    Open
                    <ArrowRight
                      size={16}
                      aria-hidden
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>

        <p className="text-caption mt-auto pt-12 text-on-hero-2">
          Prototype. All orders, people and figures are simulated.
        </p>
      </div>
    </main>
  );
}
