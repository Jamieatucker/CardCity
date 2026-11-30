import { describe, expect, it } from "vitest";
import {
  blackjackDetail,
  blackjackTotal,
  createBlackjack,
  doubleDown,
  hit,
  legalActions,
  splitHand,
  stand,
  totalLabel,
} from "@/games/blackjack/engine";
import { startBlackjack, actBlackjack } from "@/games/session";
import { sequenceSource } from "@/lib/random";
import { emptyVault } from "@/lib/vault";
import type { Card, Rank, Suit } from "@/lib/cards";

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

const quiet = sequenceSource([]);

describe("blackjack totals and dealer rules", () => {
  it("counts aces as 11 when that stays at or under 21", () => {
    expect(blackjackTotal([c("A", "spades"), c("K", "hearts")])).toMatchObject({ best: 21, soft: true, bust: false });
    expect(blackjackTotal([c("A", "spades"), c("A", "hearts")])).toMatchObject({ best: 12, soft: true });
    expect(blackjackTotal([c("A", "spades"), c("A", "hearts"), c("9", "clubs")])).toMatchObject({ best: 21, soft: true });
    expect(blackjackTotal([c("A", "spades"), c("6", "diamonds"), c("10", "clubs")])).toMatchObject({
      best: 17,
      soft: false,
    });
    expect(totalLabel([c("K", "clubs"), c("Q", "hearts"), c("2", "spades")])).toBe("Bust 22");
  });

  it("pays 3 to 2 on a player blackjack and pushes when both have one", () => {
    const playerOnly = createBlackjack(
      10,
      quiet,
      [c("A", "hearts"), c("9", "diamonds"), c("K", "spades"), c("8", "clubs")],
    );
    expect(playerOnly.phase).toBe("done");
    expect(playerOnly.hands[0].result).toBe("blackjack");
    expect(playerOnly.hands[0].payout).toBe(25);

    const both = createBlackjack(
      10,
      quiet,
      [c("A", "hearts"), c("K", "diamonds"), c("K", "spades"), c("A", "clubs")],
    );
    expect(both.hands[0].result).toBe("push");
    expect(both.hands[0].payout).toBe(10);
    expect(blackjackDetail(both)).toBe("Blackjack");
  });

  it("takes the bet when the dealer peeks and has blackjack", () => {
    const state = createBlackjack(
      10,
      quiet,
      [c("9", "hearts"), c("A", "spades"), c("8", "diamonds"), c("K", "clubs")],
    );
    expect(state.phase).toBe("done");
    expect(state.hands[0].result).toBe("loss");
    expect(state.hands[0].payout).toBe(0);
    expect(legalActions(state, 100)).toEqual([]);
  });

  it("stands the dealer on soft 17 and hits a hard 16", () => {
    const soft = stand(
      createBlackjack(10, quiet, [c("10", "hearts"), c("A", "spades"), c("9", "diamonds"), c("6", "clubs")]),
    );
    expect(soft.dealer).toHaveLength(2);
    expect(soft.hands[0].result).toBe("win");
    expect(blackjackTotal(soft.dealer).best).toBe(17);

    const hits = createBlackjack(10, quiet, [
      c("10", "hearts"),
      c("10", "clubs"),
      c("7", "diamonds"),
      c("6", "spades"),
      c("5", "hearts"),
    ]);
    const stood = stand(hits);
    expect(stood.dealer.map((card) => card.rank)).toEqual(["10", "6", "5"]);
    expect(blackjackTotal(stood.dealer).best).toBe(21);
    expect(stood.hands[0].result).toBe("loss");
  });

  it("busts the player without giving the dealer extra cards", () => {
    const live = createBlackjack(10, quiet, [
      c("10", "hearts"),
      c("9", "clubs"),
      c("6", "diamonds"),
      c("8", "spades"),
      c("K", "hearts"),
    ]);
    const busted = hit(live);
    expect(busted.phase).toBe("done");
    expect(busted.dealer).toHaveLength(2);
    expect(busted.hands[0].result).toBe("loss");
    expect(blackjackDetail(busted)).toBe("Bust");
  });

  it("doubles for one card and splits matching ranks, with aces getting one card and no blackjack", () => {
    const doubled = doubleDown(
      createBlackjack(10, quiet, [c("5", "hearts"), c("10", "clubs"), c("6", "diamonds"), c("9", "spades"), c("K", "hearts")]),
      500,
    );
    expect(doubled.hands[0].bet).toBe(20);
    expect(doubled.hands[0].cards).toHaveLength(3);
    expect(doubled.hands[0].result).toBe("win");
    expect(doubled.hands[0].payout).toBe(40);

    const split = splitHand(
      createBlackjack(10, quiet, [c("8", "hearts"), c("10", "clubs"), c("8", "diamonds"), c("9", "spades"), c("K", "hearts"), c("7", "diamonds")]),
      500,
    );
    expect(split.hands).toHaveLength(2);
    expect(split.canNatural).toBe(false);
    expect(split.phase).toBe("player");
    expect(legalActions(split, 0)).toEqual(["hit", "stand"]);

    const aces = splitHand(
      createBlackjack(10, quiet, [c("A", "hearts"), c("9", "clubs"), c("A", "diamonds"), c("8", "spades"), c("K", "hearts"), c("5", "diamonds")]),
      500,
    );
    expect(aces.phase).toBe("done");
    expect(aces.hands[0].result).not.toBe("blackjack");
    expect(aces.hands[0].result).toBe("win");
    expect(aces.hands[1].result).toBe("loss");
    expect(aces.hands[0].payout).toBe(20);
    expect(aces.hands[1].payout).toBe(0);
  });

  it("rejects odd bets and moves chips only when the hand settles", () => {
    expect(() => createBlackjack(25, quiet)).toThrow(/even/);
    const dealt = startBlackjack(
      emptyVault(),
      10,
      quiet,
      [c("10", "hearts"), c("9", "clubs"), c("6", "diamonds"), c("7", "spades"), c("K", "hearts")],
    );
    expect(dealt.chips).toBe(990);
    expect(dealt.blackjack?.phase).toBe("player");
    const done = actBlackjack(dealt, "stand");
    expect(done.chips).toBe(1010);
    expect(done.history[0]).toMatchObject({ game: "blackjack", result: "win", profit: 10, detail: "Total 16" });
  });
});
