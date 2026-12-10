import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const EMPTY_ADDRESS = {
  name: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
};

function roundPrice(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function formatPrice(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Checkout() {
  const navigate = useNavigate();

  const { cartItems, clearCart } = useCart();

  const [formData, setFormData] = useState(EMPTY_ADDRESS);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [addressLoading, setAddressLoading] = useState(true);
  const [addressLoaded, setAddressLoaded] = useState(false);
  const [addressMessage, setAddressMessage] = useState("");

  const [products, setProducts] = useState([]);
  const [pricesLoading, setPricesLoading] = useState(true);
  const [pricesError, setPricesError] = useState("");

  // Load the customer's saved delivery address.
  useEffect(() => {
    let isMounted = true;

    async function loadSavedAddress() {
      const token = localStorage.getItem("freshmartCustomerToken");

      if (!token) {
        let customerName = "";

        try {
          const customer = JSON.parse(
            localStorage.getItem("freshmartCustomer") || "null",
          );

          customerName = customer?.name || "";
        } catch {
          customerName = "";
        }

        if (isMounted) {
          setFormData({
            ...EMPTY_ADDRESS,
            name: customerName,
          });

          setAddressLoading(false);
        }

        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/auth/address`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error(
              "Your login session has expired. Please log in again.",
            );
          }

          throw new Error(data.message || "Unable to load your saved address.");
        }

        if (isMounted && data.address) {
          const hasSavedAddress = [
            data.address.phone,
            data.address.address,
            data.address.city,
            data.address.state,
            data.address.pincode,
          ].every(
            (value) => typeof value === "string" && value.trim().length > 0,
          );

          setFormData({
            ...EMPTY_ADDRESS,
            ...data.address,
          });

          setAddressLoaded(hasSavedAddress);

          if (hasSavedAddress) {
            setAddressMessage("Your saved delivery address has been loaded.");
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || "Unable to load your saved address.");
        }
      } finally {
        if (isMounted) {
          setAddressLoading(false);
        }
      }
    }

    loadSavedAddress();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch fresh prices and stock from the backend.
  async function refreshProducts() {
    setPricesLoading(true);
    setPricesError("");

    try {
      const response = await fetch(`${API_URL}/api/products`, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to refresh product prices.");
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Invalid product information received.");
      }

      setProducts(data);
      return data;
    } catch (err) {
      setPricesError(err.message || "Unable to verify current prices.");

      setProducts([]);
      return null;
    } finally {
      setPricesLoading(false);
    }
  }

  useEffect(() => {
    refreshProducts();
  }, []);

  // Match each cart entry to its current product and package.
  const checkoutItems = useMemo(() => {
    const productMap = new Map(
      products.map((product) => [String(product._id), product]),
    );

    return cartItems.map((item) => {
      const product = productMap.get(String(item._id));

      const packageOptionId = item.packageOptionId || null;

      if (!product) {
        return {
          ...item,
          packageOptionId,
          unavailable: true,
          issue: "Product is no longer available.",
        };
      }

      const options = Array.isArray(product.packageOptions)
        ? product.packageOptions
        : [];

      let selectedPackage = null;

      if (options.length > 0) {
        selectedPackage = options.find(
          (option) => String(option._id) === String(packageOptionId),
        );

        if (!selectedPackage) {
          return {
            ...item,
            packageOptionId,
            unavailable: true,
            issue:
              "This package is no longer available. Please select a package again.",
          };
        }
      } else if (packageOptionId) {
        return {
          ...item,
          packageOptionId,
          unavailable: true,
          issue: "The selected package is no longer available.",
        };
      }

      const originalPrice = Number(
        selectedPackage ? selectedPackage.price : product.price,
      );

      const discountedPrice = Number(
        selectedPackage
          ? selectedPackage.discountedPrice
          : product.discountedPrice,
      );

      const stock = Number(
        selectedPackage ? selectedPackage.stock : product.stock,
      );

      const quantity = Number(item.quantity);

      const validPricing =
        Number.isFinite(originalPrice) &&
        originalPrice >= 0 &&
        Number.isFinite(discountedPrice) &&
        discountedPrice >= 0;

      const validQuantity = Number.isInteger(quantity) && quantity > 0;

      const validStock = Number.isInteger(stock) && stock >= 0;

      let issue = "";

      if (!validPricing) {
        issue = "Current pricing is unavailable.";
      } else if (!validQuantity) {
        issue = "Invalid quantity. Please update your cart.";
      } else if (!validStock || stock < quantity) {
        issue = `Only ${
          validStock ? stock : 0
        } available. Please update your cart.`;
      }

      return {
        ...item,
        name: product.name,
        category: product.category,
        packageOptionId,
        size: selectedPackage ? selectedPackage.size : null,
        unit: selectedPackage ? selectedPackage.unit : null,
        originalPrice,
        discountPercent: Number(product.discountPercent) || 0,
        price: discountedPrice,
        stock,
        quantity,
        unavailable: Boolean(issue),
        issue,
      };
    });
  }, [products, cartItems]);

  const hasUnavailableItems = checkoutItems.some((item) => item.unavailable);

  const cartCount = checkoutItems.reduce(
    (total, item) => total + Number(item.quantity || 0),
    0,
  );

  const subtotal = roundPrice(
    checkoutItems.reduce((total, item) => {
      if (item.unavailable) {
        return total;
      }

      return total + Number(item.price) * Number(item.quantity);
    }, 0),
  );

  const deliveryCharge = subtotal === 0 || subtotal >= 500 ? 0 : 40;

  const gst = roundPrice(subtotal * 0.05);

  const grandTotal = roundPrice(subtotal + deliveryCharge + gst);

  const totalSavings = roundPrice(
    checkoutItems.reduce((total, item) => {
      if (item.unavailable) {
        return total;
      }

      return (
        total +
        Math.max(0, Number(item.originalPrice) - Number(item.price)) *
          Number(item.quantity)
      );
    }, 0),
  );

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setAddressMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setAddressMessage("");

    if (loading || pricesLoading || addressLoading) {
      return;
    }

    if (cartItems.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    if (pricesError || hasUnavailableItems) {
      setError(
        "Some product prices or stock quantities need updating. Please review your cart.",
      );
      return;
    }

    const address = {
      name: formData.name.trim(),
      phone: formData.phone.trim(),
      address: formData.address.trim(),
      city: formData.city.trim(),
      state: formData.state.trim(),
      pincode: formData.pincode.trim(),
    };

    if (Object.values(address).some((value) => !value)) {
      setError("Please complete all delivery details.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(address.phone)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (!/^\d{6}$/.test(address.pincode)) {
      setError("Enter a valid 6-digit PIN code.");
      return;
    }

    const token = localStorage.getItem("freshmartCustomerToken");

    if (!token) {
      setError(
        "Please log in with your customer account before placing an order.",
      );
      return;
    }

    setLoading(true);

    try {
      // Verify prices and stock once more immediately
      // before submitting the order.
      const productResponse = await fetch(`${API_URL}/api/products`, {
        cache: "no-store",
      });

      if (!productResponse.ok) {
        throw new Error("Unable to verify current stock. Please try again.");
      }

      const latestProducts = await productResponse.json();

      if (!Array.isArray(latestProducts)) {
        throw new Error("Invalid product information received.");
      }

      const latestProductMap = new Map(
        latestProducts.map((product) => [String(product._id), product]),
      );

      for (const item of cartItems) {
        const product = latestProductMap.get(String(item._id));

        if (!product) {
          throw new Error(
            `${item.name} is no longer available. Please update your cart.`,
          );
        }

        const options = Array.isArray(product.packageOptions)
          ? product.packageOptions
          : [];

        let stock;

        if (options.length > 0) {
          const selectedPackage = options.find(
            (option) => String(option._id) === String(item.packageOptionId),
          );

          if (!selectedPackage) {
            throw new Error(
              `The selected package for ${item.name} is unavailable. Please update your cart.`,
            );
          }

          stock = Number(selectedPackage.stock);
        } else {
          if (item.packageOptionId) {
            throw new Error(
              `The selected package for ${item.name} is unavailable.`,
            );
          }

          stock = Number(product.stock);
        }

        if (!Number.isInteger(stock) || stock < Number(item.quantity)) {
          throw new Error(
            `Insufficient stock for ${item.name}. Please update your cart.`,
          );
        }
      }

      setProducts(latestProducts);

      // Preserve the existing saved-address workflow.
      const addressResponse = await fetch(`${API_URL}/api/auth/address`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(address),
      });

      const addressData = await addressResponse.json();

      if (!addressResponse.ok) {
        throw new Error(
          addressData.message || "Unable to save your delivery address.",
        );
      }

      // Send only product identifiers, package IDs
      // and quantities. The backend calculates prices.
      const orderResponse = await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cartItems.map((item) => ({
            productId: item._id,
            packageOptionId: item.packageOptionId || null,
            quantity: Number(item.quantity),
          })),
          deliveryAddress: address,
          paymentMethod: "COD",
        }),
      });

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        if (orderResponse.status === 401) {
          throw new Error(
            "Your login session may have expired. Please log in again.",
          );
        }

        throw new Error(orderData.message || "Unable to place your order.");
      }

      if (!orderData.order?._id) {
        throw new Error("The server did not return an order confirmation.");
      }

      clearCart();

      navigate(`/order-confirmation/${orderData.order._id}`, {
        state: {
          order: orderData.order,
        },
      });
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (cartItems.length === 0) {
    return (
      <div className="container py-5 text-center">
        <i className="bi bi-cart3 display-3 text-muted"></i>

        <h3 className="mt-3">Your cart is empty</h3>

        <p className="text-muted">
          Add products before proceeding to checkout.
        </p>

        <Link to="/" className="btn btn-success">
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="container py-5">
        <Link to="/cart" className="text-success text-decoration-none">
          <i className="bi bi-arrow-left me-2"></i>
          Back to cart
        </Link>

        <h2 className="fw-bold mt-3">Checkout</h2>

        <p className="text-muted mb-4">
          Review your packages, prices and delivery details before placing your
          order.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="row g-4">
            <div className="col-lg-7">
              <div className="card border-0 shadow-sm p-4">
                <h5 className="fw-bold mb-3">Delivery Information</h5>

                {addressLoading && (
                  <p className="text-muted" role="status">
                    Loading your saved address...
                  </p>
                )}

                {!addressLoading && addressLoaded && (
                  <div className="alert alert-success py-2">
                    <i className="bi bi-check-circle me-2"></i>
                    Saved delivery address loaded.
                  </div>
                )}

                {error && (
                  <div className="alert alert-danger" role="alert">
                    {error}

                    {(error.toLowerCase().includes("log in") ||
                      error.toLowerCase().includes("session has expired")) && (
                      <div className="mt-2">
                        <Link to="/login">Go to customer login</Link>
                      </div>
                    )}
                  </div>
                )}

                {addressMessage && (
                  <div className="alert alert-info py-2" role="status">
                    {addressMessage}
                  </div>
                )}

                <div className="mb-3">
                  <label htmlFor="name" className="form-label">
                    Full name
                  </label>

                  <input
                    id="name"
                    name="name"
                    className="form-control"
                    value={formData.name}
                    onChange={handleChange}
                    autoComplete="name"
                    required
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="phone" className="form-label">
                    Mobile number
                  </label>

                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    className="form-control"
                    value={formData.phone}
                    onChange={handleChange}
                    maxLength={10}
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="10-digit mobile number"
                    required
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="address" className="form-label">
                    House number and street
                  </label>

                  <textarea
                    id="address"
                    name="address"
                    className="form-control"
                    rows="3"
                    value={formData.address}
                    onChange={handleChange}
                    autoComplete="street-address"
                    required
                  />
                </div>

                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="city" className="form-label">
                      City
                    </label>

                    <input
                      id="city"
                      name="city"
                      className="form-control"
                      value={formData.city}
                      onChange={handleChange}
                      autoComplete="address-level2"
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="state" className="form-label">
                      State
                    </label>

                    <input
                      id="state"
                      name="state"
                      className="form-control"
                      value={formData.state}
                      onChange={handleChange}
                      autoComplete="address-level1"
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="pincode" className="form-label">
                      PIN code
                    </label>

                    <input
                      id="pincode"
                      name="pincode"
                      className="form-control"
                      value={formData.pincode}
                      onChange={handleChange}
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                    />
                  </div>
                </div>

                {addressLoaded && (
                  <p className="small text-muted mt-3 mb-0">
                    You can edit these details. Your changes will be saved when
                    you place your next order.
                  </p>
                )}

                <hr className="my-4" />

                <h5 className="fw-bold mb-3">Payment Method</h5>

                <div className="border rounded p-3">
                  <div className="form-check">
                    <input
                      className="form-check-input"
                      type="radio"
                      id="cod"
                      name="paymentMethod"
                      value="COD"
                      defaultChecked
                      disabled
                    />

                    <label className="form-check-label" htmlFor="cod">
                      <strong>Cash on Delivery</strong>

                      <div className="small text-muted">
                        Pay when your order arrives.
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-5">
              <div className="card border-0 shadow-sm p-4">
                <h5 className="fw-bold mb-3">Order Summary</h5>

                {pricesLoading && (
                  <p className="text-muted" role="status">
                    Checking current prices and stock...
                  </p>
                )}

                {pricesError && (
                  <div className="alert alert-danger">
                    {pricesError}

                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger d-block mt-2"
                      onClick={refreshProducts}
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!pricesLoading &&
                  checkoutItems.map((item) => {
                    const packageLabel =
                      item.size !== null && item.size !== undefined && item.unit
                        ? `${item.size} ${item.unit}`
                        : "Standard";

                    const lineTotal = roundPrice(
                      Number(item.price) * Number(item.quantity),
                    );

                    return (
                      <div
                        key={
                          item.cartKey ||
                          `${item._id}:${item.packageOptionId || "standard"}`
                        }
                        className="border-bottom pb-3 mb-3"
                      >
                        <div className="d-flex justify-content-between gap-3">
                          <div>
                            <div className="fw-semibold">{item.name}</div>

                            <small className="text-muted d-block">
                              {packageLabel}
                            </small>

                            <small className="text-muted d-block">
                              Quantity: {item.quantity}
                            </small>

                            {!item.unavailable &&
                              Number(item.discountPercent) > 0 && (
                                <div className="mt-1">
                                  <small className="text-decoration-line-through text-muted me-2">
                                    ₹{formatPrice(item.originalPrice)}
                                  </small>

                                  <span className="badge bg-success">
                                    {item.discountPercent}% OFF
                                  </span>
                                </div>
                              )}
                          </div>

                          <span className="text-nowrap fw-semibold">
                            {item.unavailable
                              ? "Unavailable"
                              : `₹${formatPrice(lineTotal)}`}
                          </span>
                        </div>

                        {item.unavailable && (
                          <p className="small text-danger mt-2 mb-0">
                            {item.issue}
                          </p>
                        )}
                      </div>
                    );
                  })}

                {hasUnavailableItems && !pricesLoading && (
                  <div className="alert alert-warning">
                    Some cart items need attention. Please return to the cart or
                    shop to update your selection.
                  </div>
                )}

                <div className="d-flex justify-content-between mb-2">
                  <span>Total items</span>
                  <span>{cartCount}</span>
                </div>

                {totalSavings > 0 && (
                  <div className="d-flex justify-content-between mb-2 text-success">
                    <span>Category discount savings</span>

                    <span>−₹{formatPrice(totalSavings)}</span>
                  </div>
                )}

                <div className="d-flex justify-content-between mb-2">
                  <span>Subtotal (after discounts)</span>

                  <span>₹{formatPrice(subtotal)}</span>
                </div>

                <div className="d-flex justify-content-between mb-2">
                  <span>Delivery</span>

                  <span>
                    {deliveryCharge === 0
                      ? "Free"
                      : `₹${formatPrice(deliveryCharge)}`}
                  </span>
                </div>

                <div className="d-flex justify-content-between mb-3">
                  <span>Estimated GST (5%)</span>

                  <span>₹{formatPrice(gst)}</span>
                </div>

                {subtotal > 0 && subtotal < 500 && (
                  <p className="small text-muted mb-3">
                    Add ₹{formatPrice(500 - subtotal)} more for free delivery.
                  </p>
                )}

                <hr />

                <div className="d-flex justify-content-between mb-4">
                  <strong>Estimated total</strong>

                  <strong className="text-success">
                    ₹{formatPrice(grandTotal)}
                  </strong>
                </div>

                <button
                  type="submit"
                  className="btn btn-success w-100"
                  disabled={
                    loading ||
                    addressLoading ||
                    pricesLoading ||
                    Boolean(pricesError) ||
                    hasUnavailableItems ||
                    cartItems.length === 0
                  }
                >
                  {loading
                    ? "Placing Order..."
                    : "Place Order — Cash on Delivery"}
                </button>

                <p className="small text-muted mt-3 mb-0">
                  Final prices, discounts, stock, GST and delivery charges are
                  calculated by the server.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Checkout;
