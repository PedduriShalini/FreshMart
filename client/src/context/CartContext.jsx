import { createContext, useContext, useState, useEffect } from "react";

const CartContext = createContext();

function roundPrice(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function CartProvider({ children }) {
  // Restore saved cart
  const [cartItems, setCartItems] = useState(() => {
    try {
      const savedCart = JSON.parse(localStorage.getItem("freshmart-cart"));

      return Array.isArray(savedCart) ? savedCart : [];
    } catch {
      return [];
    }
  });

  // Save cart whenever it changes
  useEffect(() => {
    localStorage.setItem("freshmart-cart", JSON.stringify(cartItems));
  }, [cartItems]);

  // Find an item using cart key or product ID
  function findItem(items, identifier) {
    const exactItem = items.find((item) => item.cartKey === String(identifier));

    if (exactItem) {
      return exactItem;
    }

    const matches = items.filter(
      (item) => String(item._id) === String(identifier),
    );

    return matches.length === 1 ? matches[0] : null;
  }

  // Add product to cart
  function addToCart(product, packageOptionId = null) {
    const options = product.packageOptions || [];

    let selectedPackage = null;

    if (options.length > 0) {
      selectedPackage = packageOptionId
        ? options.find(
            (option) => String(option._id) === String(packageOptionId),
          )
        : options[0];

      if (!selectedPackage) return;
    } else if (packageOptionId) {
      return;
    }

    const packageId = selectedPackage ? String(selectedPackage._id) : null;

    const cartKey = `${product._id}:${packageId || "standard"}`;

    const originalPrice = Number(
      selectedPackage ? selectedPackage.price : product.price,
    );

    const discountPercent = Number(product.discountPercent) || 0;

    const source = selectedPackage || product;

    const price = Number(
      source.discountedPrice ??
        roundPrice(originalPrice * (1 - discountPercent / 100)),
    );

    const stock = Number(source.stock);

    if (
      !product._id ||
      !Number.isFinite(originalPrice) ||
      !Number.isFinite(price) ||
      !Number.isFinite(stock) ||
      stock < 1 ||
      price < 0
    ) {
      return;
    }

    const newItem = {
      _id: String(product._id),
      productId: String(product._id),
      cartKey,
      name: product.name,
      image: product.image,
      category: product.category,
      packageOptionId: packageId,
      size: selectedPackage?.size ?? null,
      unit: selectedPackage?.unit ?? null,
      originalPrice,
      discountPercent,
      discountAmount: roundPrice(originalPrice - price),
      discountedPrice: price,
      price,
      stock,
      quantity: 1,
    };

    setCartItems((items) => {
      const existingItem = items.find((item) => item.cartKey === cartKey);

      if (existingItem) {
        if (existingItem.quantity >= stock) {
          return items;
        }

        return items.map((item) =>
          item.cartKey === cartKey
            ? { ...newItem, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [...items, newItem];
    });
  }

  // Increase quantity
  function increaseQuantity(identifier) {
    setCartItems((items) => {
      const selectedItem = findItem(items, identifier);

      if (!selectedItem) return items;

      return items.map((item) => {
        if (item.cartKey === selectedItem.cartKey) {
          if (item.stock !== null && item.quantity >= item.stock) {
            return item;
          }

          return { ...item, quantity: item.quantity + 1 };
        }

        return item;
      });
    });
  }

  // Decrease quantity
  function decreaseQuantity(identifier) {
    setCartItems((items) => {
      const selectedItem = findItem(items, identifier);

      if (!selectedItem) return items;

      return items
        .map((item) =>
          item.cartKey === selectedItem.cartKey
            ? { ...item, quantity: item.quantity - 1 }
            : item,
        )
        .filter((item) => item.quantity > 0);
    });
  }

  // Remove product
  function removeFromCart(identifier) {
    setCartItems((items) => {
      const selectedItem = findItem(items, identifier);

      if (!selectedItem) return items;

      return items.filter((item) => item.cartKey !== selectedItem.cartKey);
    });
  }

  // Empty cart
  function clearCart() {
    setCartItems([]);
  }

  // Calculate total quantity
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  // Calculate total price
  const cartTotal = roundPrice(
    cartItems.reduce((total, item) => total + item.price * item.quantity, 0),
  );

  return (
    <CartContext.Provider
      value={{
        cartItems,
        cartCount,
        cartTotal,
        addToCart,
        increaseQuantity,
        decreaseQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
