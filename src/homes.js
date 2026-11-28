// Homes you can buy on the estate (city map only). Owning one makes its garage a safe spot:
// ride in while wanted and the cops lose you. Inside you can sleep, pick a bike, or make it
// the place you respawn.
export const HOMES = [
  { id: 'apt', name: 'Seaview Apartment', price: 150000, blurb: 'Top-floor flat on the corner of the estate with a garage under the building. Small, but it\'s yours.' },
  { id: 'house', name: 'Corner House', price: 300000, blurb: 'A proper house with a pitched roof, a front hedge and its own driveway and garage.' },
  { id: 'mansion', name: 'Ocean Mansion', price: 500000, blurb: 'Two storeys, porch columns, a pool out front and a double garage. You made it.' },
];
export const HOME_BY_ID = Object.fromEntries(HOMES.map((h) => [h.id, h]));
