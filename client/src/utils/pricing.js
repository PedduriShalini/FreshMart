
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

// Get all package options for a product.
export function getPackageOptions(product) {
  if (!product) {
    return [];
  }

  return Array.isArray(product.packageOptions)
    ? product.packageOptions
    : [];
}

// Get the selected package.
// When no ID is supplied, select the first package.
export function getSelectedPackage(
  product,
  packageOptionId = null
) {
  const options = getPackageOptions(product);

  if (options.length === 0) {
    return null;
  }

  if (packageOptionId) {
    return (
      options.find(
        (option) =>
          String(option._id) ===
          String(packageOptionId)
      ) || null
    );
  }

  return options[0];
}

// Convert package details into readable text.
export function getPackageLabel(
  packageOption
) {
  if (!packageOption) {
    return "Standard";
  }

  return `${packageOption.size} ${packageOption.unit}`;
}

// Get the original price, discounted price,
// discount percentage, and savings.
export function getProductPricing(
  product,
  packageOptionId = null
) {
  if (!product) {
    return {
      originalPrice: 0,
      discountedPrice: 0,
      discountPercent: 0,
      discountAmount: 0,
      stock: 0,
      packageOption: null,
      packageLabel: "Standard",
    };
  }

  const options = getPackageOptions(product);

  const selectedPackage = getSelectedPackage(
    product,
    packageOptionId
  );

  // If the product has package options but the
  // requested package does not exist, do not
  // silently substitute the standard product.
  if (
    options.length > 0 &&
    !selectedPackage
  ) {
    return null;
  }

  const originalPrice = roundPrice(
    selectedPackage
      ? selectedPackage.price
      : product.price
  );

  const discountPercent =
    getDiscountPercent(product.category);

  // Use the backend's calculated discounted
  // price when available.
  const backendDiscountedPrice =
    selectedPackage
      ? selectedPackage.discountedPrice
      : product.discountedPrice;

  const discountedPrice =
    backendDiscountedPrice !== undefined &&
    backendDiscountedPrice !== null
      ? roundPrice(backendDiscountedPrice)
      : calculateDiscountedPrice(
          originalPrice,
          discountPercent
        );

  const discountAmount = roundPrice(
    Math.max(
      0,
      originalPrice - discountedPrice
    )
  );

  const stock = Number(
    selectedPackage
      ? selectedPackage.stock
      : product.stock
  ) || 0;

  return {
    originalPrice,
    discountedPrice,
    discountPercent,
    discountAmount,
    stock,
    packageOption: selectedPackage,
    packageLabel:
      getPackageLabel(selectedPackage),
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
