/* /rewards: membership card (flip to QR), tier ladder, catalogue, vouchers, activity. */
import { UserRound } from "lucide-react";
import { useAppStore } from "@/store";
import { useTierInfo } from "@/store/hooks";
import { formatPoints } from "@/lib/format";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";
import { MembershipCard } from "@/features/account/MembershipCard";
import { TierProgress } from "@/features/account/TierProgress";
import { RewardsCatalogue } from "@/features/account/RewardsCatalogue";
import { VoucherWallet } from "@/features/account/VoucherWallet";
import { ActivityFeed } from "@/features/account/ActivityFeed";
import { HowPointsWork } from "@/features/account/HowPointsWork";
import { memberIdFor } from "@/features/account/account-utils";

export function RewardsScreen() {
  const points = useAppStore((s) => s.points);
  const statusPoints = useAppStore((s) => s.statusPoints);
  const user = useAppStore((s) => s.user);
  const openSheet = useAppStore((s) => s.openSheet);
  const tier = useTierInfo();
  const isGuest = user.status === "guest";

  return (
    <Screen>
      <NavBar title="Rewards" variant="large" />
      <div className="space-y-8 px-5">
        <div className="space-y-3">
          <MembershipCard
            tierName={tier.tier.name}
            points={points}
            memberId={memberIdFor(user.phone)}
            holder={user.name}
            isGuest={isGuest}
          />
          {isGuest && (
            <div className="flex items-center gap-3 rounded-md border border-hairline bg-surface p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg-2">
                <UserRound size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <p className="min-w-0 flex-1 text-body text-fg">
                Sign in to keep your {formatPoints(points)} points
                <span className="block text-caption text-fg-2">They're only on this phone right now.</span>
              </p>
              <Button size="sm" onClick={() => openSheet({ type: "sign-in" })}>
                Sign in
              </Button>
            </div>
          )}
        </div>

        <TierProgress info={tier} statusPoints={statusPoints} />
        <RewardsCatalogue points={points} />
        <VoucherWallet />
        <ActivityFeed />
        <HowPointsWork />
      </div>
    </Screen>
  );
}
