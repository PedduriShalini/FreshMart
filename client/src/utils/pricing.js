
const DISCOUNT_RULES = {
  fruitsandvegetables: 30,
  fruitandvegetable: 30,
  bakeryandbiscuits: 25,
  bakeryandbiscuit: 25,
  bakery: 25,
};

// Normalize category names so small formatting
// differences do not affect discount matching.
export function normalizeCategory(category) {
  return String(category || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

// Get the discount percentage for a category.
export function getDiscountPercent(category) {
  const normalizedCategory =
    normalizeCategory(category);

  return DISCOUNT_RULES[normalizedCategory] || 0;
}

// Round a price to two decimal places.
export function roundPrice(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 0;
  }

  return Math.round(
    (number + Number.EPSILON) * 100
  ) / 100;
}

// Format a price for display in Indian rupees.
export function formatPrice(value) {
  return roundPrice(value).toLocaleString(
    "en-IN",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );
}

// Calculate a discounted price.
export function calculateDiscountedPrice(
  originalPrice,
  discountPercent
) {
  const price = Number(originalPrice);
  const percent = Number(discountPercent);

  if (!Number.isFinite(price) || price < 0) {
    return 0;
  }

  if (!Number.isFinite(percent)) {
    return roundPrice(price);
  }

  const safePercent = Math.max(
    0,
    Math.min(100, percent)
  );

  return roundPrice(
    price * (1 - safePercent / 100)
  );
}

// Price information for one product.
export function getProductPricing(product) {
  const originalPrice = roundPrice(product.price);
  const discountPercent = Number(product.discountPercent ?? getDiscountPercent(product.category));
  const discountedPrice = roundPrice(product.discountedPrice ?? calculateDiscountedPrice(originalPrice, discountPercent));
  return {
    originalPrice, discountPercent, discountedPrice,
    discountAmount: roundPrice(Math.max(0, originalPrice - discountedPrice)),
    stock: Number(product.stock) || 0
  };
}

// Calculate a cart subtotal using the
// discounted unit prices stored in cart items.
export function calculateCartSubtotal(
  cartItems = []
) {
  return roundPrice(
    cartItems.reduce((total, item) => {
      const price = Number(item.price) || 0;
      const quantity =
        Number(item.quantity) || 0;

      return total + price * quantity;
    }, 0)
  );
}

// Calculate how much a customer saves.
export function calculateTotalSavings(
  cartItems = []
) {
  return roundPrice(
    cartItems.reduce((total, item) => {
      const originalPrice = Number(
        item.originalPrice ?? item.price
      ) || 0;

      const discountedPrice =
        Number(item.price) || 0;

      const quantity =
        Number(item.quantity) || 0;

      const savings = Math.max(
        0,
        originalPrice - discountedPrice
      );

      return total + savings * quantity;
    }, 0)
  );
}

// Calculate estimated GST, delivery, and total.
// The backend remains the final pricing authority.
export function calculateOrderSummary(
  cartItems = []
) {
  const subtotal =
    calculateCartSubtotal(cartItems);

  const gst = roundPrice(
    subtotal * 0.05
  );

  const deliveryCharge =
    subtotal === 0 || subtotal >= 500
      ? 0
      : 40;

  const grandTotal = roundPrice(
    subtotal + gst + deliveryCharge
  );

  return {
    subtotal,
    gst,
    deliveryCharge,
    grandTotal,
    totalSavings:
      calculateTotalSavings(cartItems),
  };
}
