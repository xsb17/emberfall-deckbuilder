// Draw pile, discard pile and exhaust pile. A deck is a plain list of card
// instances; this module owns the shuffling and the draw/discard flow.
export function createPiles(deck, rng) {
  return {
    draw: rng.shuffle(deck.slice()),
    discard: [],
    exhaust: [],
    hand: [],
  };
}

/** Draw `n` cards into the hand (hand cap respected), reshuffling discard when empty. */
export function drawCards(piles, rng, n, handCap) {
  let drawn = 0;
  for (let i = 0; i < n; i += 1) {
    if (piles.hand.length >= handCap) break;
    if (piles.draw.length === 0) {
      if (piles.discard.length === 0) break;
      piles.draw = rng.shuffle(piles.discard);
      piles.discard = [];
    }
    piles.hand.push(piles.draw.pop());
    drawn += 1;
  }
  return drawn;
}

/** Move a hand card to discard (or exhaust) after it is played. */
export function playCardFromHand(piles, index, exhaust) {
  const [card] = piles.hand.splice(index, 1);
  if (exhaust) piles.exhaust.push(card);
  else piles.discard.push(card);
  return card;
}

/** At the end of the turn the whole hand goes to discard. */
export function discardHand(piles) {
  piles.discard.push(...piles.hand);
  piles.hand = [];
}

export function pileCounts(piles) {
  return { draw: piles.draw.length, discard: piles.discard.length, exhaust: piles.exhaust.length, hand: piles.hand.length };
}
