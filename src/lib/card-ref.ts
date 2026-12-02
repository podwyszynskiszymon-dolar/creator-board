/**
 * A card's short ID, as shown in the card panel: the board key and the card's
 * number on that board, padded to 3 digits ("GAM-012"; "GAM-1234" past 999).
 */
export function cardRef(boardKey: string, number: number): string {
  return `${boardKey}-${String(number).padStart(3, "0")}`;
}
