/* /home ("Tonight"): greeting, the live session card, your usual, popular rail, now showing. */
import { useNavigate } from "react-router-dom";
import { Bell, MapPin } from "lucide-react";
import { greetingFor } from "@/lib/format";
import { THEATRE } from "@/data/session";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline, useUnreadCount } from "@/store/hooks";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { LinkSeatCard, SessionCard } from "@/features/home/SessionCard";
import { UsualCard } from "@/features/home/UsualCard";
import { IntervalDealCard } from "@/features/home/IntervalDealCard";
import { shouldShowIntervalDeal } from "@/features/home/show-state";
import { NowShowingRail, PopularRail } from "@/features/home/Rails";

export function HomeScreen() {
  const navigate = useNavigate();
  const now = useNow(60_000);
  const name = useAppStore((s) => s.user.name);
  const setDemoOpen = useAppStore((s) => s.setDemoOpen);
  const unread = useUnreadCount();
  const t = useSessionTimeline();
  const firstName = name?.split(" ")[0];
  const greeting = `${greetingFor(now)}${firstName ? `, ${firstName}` : ""}`;

  return (
    <Screen>
      <NavBar
        title={greeting}
        // The greeting is drawn in the subtitle so it never collapses into the bar beside the logo.
        hideTitle
        variant="large"
        logo
        onLogoLongPress={() => setDemoOpen(true)}
        trailing={
          <>
            <IconButton icon={Bell} label="Notifications" badge={unread} onClick={() => navigate("/notifications")} />
            <Avatar name={name} to="/you" />
          </>
        }
        subtitle={
          <>
            <p aria-hidden className="-mt-1 text-title-1 text-fg">
              {greeting}
            </p>
            <p className="mt-1 flex items-center gap-1 text-label text-fg-2">
              <MapPin size={16} strokeWidth={1.75} aria-hidden />
              {THEATRE.name} · {THEATRE.location.split(",")[0]}
            </p>
          </>
        }
      />
      <div className="space-y-8 px-5 pt-3">
        {t ? <SessionCard timeline={t} /> : <LinkSeatCard />}

        {shouldShowIntervalDeal(t) && t && (
          <section aria-label="Interval deal">
            <IntervalDealCard timeline={t} />
          </section>
        )}

        <section aria-labelledby="home-usual">
          <SectionHeader id="home-usual" title="Your usual" subtitle="One tap, exactly how you like it" />
          <UsualCard />
        </section>

        <section aria-labelledby="home-popular">
          <SectionHeader id="home-popular" title="Popular right now" to="/menu" />
          <PopularRail />
        </section>

        <section aria-labelledby="home-movies">
          <SectionHeader id="home-movies" title="Now showing" subtitle={`Today at ${THEATRE.name}`} />
          <NowShowingRail />
        </section>
      </div>
    </Screen>
  );
}
