import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";

const DELIVERY_CHARGE = 40;
const FREE_DELIVERY_MINIMUM = 500;
const GST_RATE = 0.05;

function roundPrice(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function formatPrice(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Cart() {
  const navigate = useNavigate();

  const {
    cartItems,
    cartCount,
    cartTotal,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
  } = useCart();

  const subtotal = roundPrice(Number(cartTotal) || 0);

  const deliveryCharge =
    subtotal === 0 || subtotal >= FREE_DELIVERY_MINIMUM ? 0 : DELIVERY_CHARGE;

  const gst = roundPrice(subtotal * GST_RATE);

  const grandTotal = roundPrice(subtotal + deliveryCharge + gst);

  const totalSavings = roundPrice(
    cartItems.reduce((total, item) => {
      const originalPrice = Number(item.originalPrice ?? item.price);

      const discountedPrice = Number(item.price);

      return (
        total +
        Math.max(0, originalPrice - discountedPrice) * Number(item.quantity)
      );
    }, 0),
  );

  const hasStockIssue = cartItems.some((item) => {
    const stock = Number(item.stock);

    return (
      item.stock !== null &&
      item.stock !== undefined &&
      (!Number.isFinite(stock) || stock < item.quantity)
    );
  });

  function handleCheckout() {
    if (cartItems.length === 0 || hasStockIssue) {
      return;
    }

    navigate("/checkout");
  }

  return (
    <div className="container py-5">
      <h2 className="fw-bold mb-4">My Shopping Cart</h2>

      {cartItems.length === 0 ? (
        <div className="text-center py-5">
          <i className="bi bi-cart3 display-3 text-muted"></i>

          <h4 className="mt-3">Your cart is empty</h4>

          <p className="text-muted">
            Add some products to your cart to get started.
          </p>

          <Link to="/" className="btn btn-success mt-2">
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-8">
            {cartItems.map((item) => {
              const cartKey =
                item.cartKey ||
                `${item._id}:${item.packageOptionId || "standard"}`;

              const packageLabel =
                item.size !== null && item.size !== undefined && item.unit
                  ? `${item.size} ${item.unit}`
                  : "Standard";

              const originalPrice = Number(item.originalPrice ?? item.price);

              const discountedPrice = Number(item.price);

              const discountPercent = Number(item.discountPercent) || 0;

              const lineTotal = roundPrice(
                discountedPrice * Number(item.quantity),
              );

              const stock = Number(item.stock);

              const stockUnavailable =
                item.stock !== null &&
                item.stock !== undefined &&
                (!Number.isFinite(stock) || stock < item.quantity);

              const atStockLimit =
                item.stock !== null &&
                item.stock !== undefined &&
                Number.isFinite(stock) &&
                item.quantity >= stock;

              return (
                <div className="card p-3 mb-3" key={cartKey}>
                  <div className="row align-items-center g-3">
                    <div className="col-4 col-md-2">
                      <Link to={`/product?id=${item._id}`}>
                        <img
                          src={
                            item.image || "/images/products/product-img-1.jpg"
                          }
                          alt={item.name || "Product"}
                          className="img-fluid"
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src =
                              "/images/products/product-img-1.jpg";
                          }}
                          style={{
                            height: "100px",
                            width: "100%",
                            objectFit: "contain",
                          }}
                        />
                      </Link>
                    </div>

                    <div className="col-8 col-md-4">
                      <Link
                        to={`/product?id=${item._id}`}
                        className="text-decoration-none text-dark"
                      >
                        <h6 className="mb-1">{item.name}</h6>
                      </Link>

                      <small className="text-muted d-block">
                        {item.category}
                      </small>

                      <span className="badge bg-light text-dark border mt-2">
                        {packageLabel}
                      </span>

                      <div className="mt-2">
                        <strong className="text-success">
                          ₹{formatPrice(discountedPrice)}
                        </strong>

                        <small className="text-muted ms-1">each</small>
                      </div>

                      {discountPercent > 0 && (
                        <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                          <small className="text-muted text-decoration-line-through">
                            ₹{formatPrice(originalPrice)}
                          </small>

                          <span className="badge bg-success">
                            {discountPercent}% OFF
                          </span>
                        </div>
                      )}

                      {stockUnavailable && (
                        <p className="small text-danger mt-2 mb-0">
                          Only {Number.isFinite(stock) ? Math.max(0, stock) : 0}{" "}
                          available. Please reduce the quantity.
                        </p>
                      )}
                    </div>

                    <div className="col-7 col-md-3">
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          className="btn btn-outline-success btn-sm"
                          aria-label={`Decrease ${item.name} ${packageLabel} quantity`}
                          disabled={item.quantity <= 1}
                          onClick={() => decreaseQuantity(cartKey)}
                        >
                          −
                        </button>

                        <span className="fw-semibold">{item.quantity}</span>

                        <button
                          type="button"
                          className="btn btn-outline-success btn-sm"
                          aria-label={`Increase ${item.name} ${packageLabel} quantity`}
                          disabled={atStockLimit}
                          onClick={() => increaseQuantity(cartKey)}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="col-5 col-md-3 text-end">
                      <strong>₹{formatPrice(lineTotal)}</strong>

                      <button
                        type="button"
                        className="btn btn-link text-danger d-block ms-auto p-0 mt-2"
                        onClick={() => removeFromCart(cartKey)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="col-lg-4">
            <div className="card p-4">
              <h5 className="fw-bold mb-3">Order Summary</h5>

              <div className="d-flex justify-content-between mb-2">
                <span>Total items</span>
                <span>{cartCount}</span>
              </div>

              {totalSavings > 0 && (
                <div className="d-flex justify-content-between mb-2 text-success">
                  <span>Category discounts saved</span>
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

              {subtotal > 0 && subtotal < FREE_DELIVERY_MINIMUM && (
                <p className="small text-muted mb-3">
                  Add ₹{formatPrice(FREE_DELIVERY_MINIMUM - subtotal)} more for
                  free delivery.
                </p>
              )}

              <hr />

              <div className="d-flex justify-content-between mb-3">
                <strong>Estimated total</strong>

                <strong className="text-success">
                  ₹{formatPrice(grandTotal)}
                </strong>
              </div>

              {hasStockIssue && (
                <div className="alert alert-warning small" role="alert">
                  One or more cart items exceed the available stock. Please
                  adjust their quantities before checkout.
                </div>
              )}

              <button
                type="button"
                className="btn btn-success w-100"
                onClick={handleCheckout}
                disabled={cartItems.length === 0 || hasStockIssue}
              >
                Proceed to Checkout
              </button>

              <Link to="/" className="btn btn-outline-success w-100 mt-2">
                Continue Shopping
              </Link>

              <p className="small text-muted mt-3 mb-0">
                Final prices and stock availability will be verified when your
                order is placed.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Cart;
