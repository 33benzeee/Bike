// Homes you can buy on the estate (city map only). Owning one makes its garage a safe spot:
// ride in while wanted and the cops lose you. Inside you can sleep, pick a bike, or make it
// the place you respawn.
export const HOMES = [
  { id: 'apt', name: 'Seaview Apartment', price: 150000, blurb: 'A ground-floor flat with its own garage: living room with a kitchen corner, and a bedroom at the back. Small, but it\'s yours.' },
  { id: 'house', name: 'Corner House', price: 300000, blurb: 'A proper house with a pitched roof and a front hedge: garage, living room, kitchen and bedroom.' },
  { id: 'mansion', name: 'Ocean Mansion', price: 500000, blurb: 'Porch columns, a pool out front, a garage for the whole collection, a great room, a bedroom and a home cinema. You made it.' },
];
export const HOME_BY_ID = Object.fromEntries(HOMES.map((h) => [h.id, h]));
