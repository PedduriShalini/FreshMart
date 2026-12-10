import { createContext, useContext, useEffect, useState } from "react";

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("freshmart-simple-cart"));

      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("freshmart-simple-cart", JSON.stringify(cartItems));
  }, [cartItems]);

  function addToCart(product) {
    const id = String(product._id);
    const stock = Number(product.stock);
    const price = Number(product.discountedPrice ?? product.price);

    if (
      !product._id ||
      !Number.isInteger(stock) ||
      stock < 1 ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      return;
    }

    setCartItems((items) => {
      const existing = items.find((item) => item._id === id);

      if (existing) {
        if (existing.quantity >= stock) {
          return items;
        }

        return items.map((item) =>
          item._id === id
            ? {
                ...item,
                stock,
                price,
                originalPrice: Number(product.price),
                quantity: item.quantity + 1,
              }
            : item,
        );
      }

      return [
        ...items,
        {
          _id: id,
          productId: id,
          cartKey: id + ":standard",
          name: product.name,
          image: product.image,
          category: product.category,
          originalPrice: Number(product.price),
          discountPercent: Number(product.discountPercent) || 0,
          price,
          discountedPrice: price,
          stock,
          quantity: 1,
        },
      ];
    });
  }

  function matches(item, id) {
    return item._id === String(id) || item.cartKey === String(id);
  }

  function increaseQuantity(id) {
    setCartItems((items) =>
      items.map((item) =>
        matches(item, id) && item.quantity < item.stock
          ? { ...item, quantity: item.quantity + 1 }
          : item,
      ),
    );
  }

  function decreaseQuantity(id) {
    setCartItems((items) =>
      items
        .map((item) =>
          matches(item, id) ? { ...item, quantity: item.quantity - 1 } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }

  function removeFromCart(id) {
    setCartItems((items) => items.filter((item) => !matches(item, id)));
  }

  function clearCart() {
    setCartItems([]);
  }

  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  const cartTotal = cartItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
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
