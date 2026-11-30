import { Link, useLocation } from "react-router-dom";
import { STARTING_CHIPS } from "@config/table";
import { rebuy } from "@/games/session";
import { useVault } from "@/components/VaultProvider";
import { formatChips } from "@utils/format";

const LINKS = [
  { href: "/", label: "Lobby" },
  { href: "/blackjack", label: "Blackjack" },
  { href: "/poker", label: "Hold'em" },
  { href: "/roulette", label: "Roulette" },
  { href: "/bonanza", label: "Bonanza" },
  { href: "/stats", label: "Stats" },
];

function current(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteFrame({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { vault, hydrated, update } = useVault();
  const canRebuy = hydrated && vault.chips < STARTING_CHIPS && !unfinished(vault);

  return (
    <>
      <div className="sky" aria-hidden="true">
        <div className="grid-floor" />
      </div>
      <div className="shell">
        <a className="skip" href="#table">
          Skip to table
        </a>
        <header className="topbar">
          <Link to="/" className="brand">
            <span>Card City</span>
            <small>Miami after dark</small>
          </Link>
          <nav className="nav" aria-label="Games">
            {LINKS.map((link) => (
              <Link key={link.href} to={link.href} aria-current={current(pathname, link.href) ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="wallet">
            <span>Wallet</span>
            <strong>{hydrated ? formatChips(vault.chips) : "…"}</strong>
            {canRebuy ? (
              <button type="button" className="btn btn-cyan btn-small" onClick={() => update(rebuy)}>
                Rebuy
              </button>
            ) : null}
          </div>
        </header>
        {vault.notice ? (
          <p className="notice" role="status">
            {vault.notice}
          </p>
        ) : null}
        <main id="table">{children}</main>
        <footer className="fineprint">
          Local play only. Chips are not money. One shuffled shoe deals both seats. Every roulette pocket is 1 in 38.
          Saves stay in this browser.
        </footer>
      </div>
    </>
  );
}

function unfinished(vault: {
  blackjack: { paid: boolean } | null;
  poker: { paid: boolean } | null;
  bonanza: { paid: boolean } | null;
}): boolean {
  if (vault.blackjack && !vault.blackjack.paid) return true;
  if (vault.poker && !vault.poker.paid) return true;
  if (vault.bonanza && !vault.bonanza.paid) return true;
  return false;
}
