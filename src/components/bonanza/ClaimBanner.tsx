import { claimPotLabel, type ClaimPotId } from "@/games/bonanza/engine";

interface ClaimBannerProps {
  pot: ClaimPotId;
  message: string;
}

/** Paced claim-phase banner: which pot is being called and the table message. */
export function ClaimBanner({ pot, message }: ClaimBannerProps) {
  return (
    <div className="claim-banner" role="status">
      <strong>Calling {claimPotLabel(pot)}</strong>
      <span>{message}</span>
    </div>
  );
}
