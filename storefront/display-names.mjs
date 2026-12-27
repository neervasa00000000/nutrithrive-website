// Page labels only. The catalogue name in data.js also feeds the cart, PayPal and the Merchant feed, which keep it.
export const DISPLAY_NAME = {
  "diwali-gift-box": "Tea, Curry Leaf & Soap Gift Box",
};

export function displayName(p) {
  return DISPLAY_NAME[p.id] || p.name;
}

export function displayLabel(p) {
  return DISPLAY_NAME[p.id] || `${p.name} ${p.variant}`;
}
