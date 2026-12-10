import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import {
  getProductPricing,
  getPackageOptions,
  formatPrice,
} from "../utils/pricing";
import "../styles/products.css";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const FALLBACK_IMAGE = "/images/products/product-img-1.jpg";

function ProductCard({
  product,
  cartItems,
  addToCart,
  increaseQuantity,
  decreaseQuantity,
}) {
  const packageOptions = getPackageOptions(product);

  const [selectedPackageId, setSelectedPackageId] = useState(
    packageOptions.length > 0 ? String(packageOptions[0]._id) : "",
  );

  const activePackageId = packageOptions.length > 0 ? selectedPackageId : null;

  const pricing = getProductPricing(product, activePackageId);

  const category =
    typeof product.category === "string"
      ? product.category
      : product.category?.name || "";

  const cartKey = `${product._id}:${activePackageId || "standard"}`;

  const cartItem = cartItems.find((item) => item.cartKey === cartKey);

  const cartQuantity = Number(cartItem?.quantity || 0);

  const stock = Number(pricing?.stock || 0);

  const isOutOfStock = stock <= 0;

  const reachedStockLimit = stock > 0 && cartQuantity >= stock;

  function handlePackageChange(event) {
    setSelectedPackageId(event.target.value);
  }

  function handleAddToCart() {
    if (!pricing || isOutOfStock) {
      return;
    }

    addToCart(product, activePackageId);
  }

  function handleIncrease() {
    if (reachedStockLimit) {
      return;
    }

    increaseQuantity(cartKey);
  }

  function handleDecrease() {
    decreaseQuantity(cartKey);
  }

  return (
    <article className="product-card">
      <Link
        to={`/product?id=${product._id}`}
        className="product-details-link"
        aria-label={`View ${product.name} details`}
      >
        <div className="product-image-container">
          <img
            src={product.image || FALLBACK_IMAGE}
            className="product-image"
            alt={product.name}
            loading="lazy"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = FALLBACK_IMAGE;
            }}
          />
        </div>

        <div className="product-information">
          <small className="product-category">{category}</small>

          <h3 className="product-title" title={product.name}>
            {product.name}
          </h3>
        </div>
      </Link>

      {packageOptions.length > 0 && (
        <div className="px-3 mt-2">
          <label
            htmlFor={`package-${product._id}`}
            className="small text-muted d-block mb-1"
          >
            Package Size
          </label>

          <select
            id={`package-${product._id}`}
            className="form-select form-select-sm"
            value={selectedPackageId}
            onChange={handlePackageChange}
            aria-label={`Select package size for ${product.name}`}
          >
            {packageOptions.map((option) => (
              <option key={option._id} value={String(option._id)}>
                {option.size} {option.unit}
                {" — "}₹{formatPrice(option.discountedPrice ?? option.price)}
                {Number(option.stock) <= 0 ? " (Out of Stock)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="product-card-bottom">
        <div>
          {pricing && (
            <>
              <strong className="product-price d-block">
                ₹{formatPrice(pricing.discountedPrice)}
              </strong>

              {pricing.discountPercent > 0 && (
                <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                  <small className="text-muted text-decoration-line-through">
                    ₹{formatPrice(pricing.originalPrice)}
                  </small>

                  <span className="badge bg-success">
                    {pricing.discountPercent}% OFF
                  </span>
                </div>
              )}

              {isOutOfStock && (
                <small className="text-danger d-block mt-1">Out of Stock</small>
              )}
            </>
          )}
        </div>

        {!cartItem ? (
          <button
            type="button"
            className="btn btn-success btn-sm product-add-button"
            onClick={handleAddToCart}
            aria-label={`Add ${product.name} to cart`}
            disabled={isOutOfStock || !pricing}
          >
            {isOutOfStock ? (
              "Sold Out"
            ) : (
              <>
                <i className="bi bi-plus-lg me-1" />
                Add
              </>
            )}
          </button>
        ) : (
          <div className="product-quantity-controls">
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={handleDecrease}
              aria-label={`Decrease ${product.name} quantity`}
            >
              −
            </button>

            <span aria-live="polite">{cartQuantity}</span>

            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={handleIncrease}
              aria-label={`Increase ${product.name} quantity`}
              disabled={reachedStockLimit}
            >
              +
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function Products({ selectedCategory = "", searchText = "" }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const { cartItems, addToCart, increaseQuantity, decreaseQuantity } =
    useCart();

  useEffect(() => {
    let isMounted = true;

    async function fetchProducts() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/api/products`);

        if (!response.ok) {
          throw new Error("Failed to load products.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid product data received.");
        }

        if (isMounted) {
          setProducts(data);
        }
      } catch (err) {
        console.error("Error fetching products:", err);

        if (isMounted) {
          setError("Unable to load products. Please try again.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchProducts();

    return () => {
      isMounted = false;
    };
  }, [retryCount]);

  const search = (searchText || "").trim().toLowerCase();

  const filteredProducts = products.filter((product) => {
    const category =
      typeof product.category === "string"
        ? product.category
        : product.category?.name || "";

    const matchesCategory = !selectedCategory || category === selectedCategory;

    const matchesSearch =
      !search ||
      (product.name || "").toLowerCase().includes(search) ||
      category.toLowerCase().includes(search);

    return matchesCategory && matchesSearch;
  });

  return (
    <section
      className="container py-5 freshmart-products"
      id="featured-products"
    >
      <div className="products-heading mb-4">
        <h2 className="fw-bold">
          {selectedCategory
            ? selectedCategory
            : search
              ? "Search Results"
              : "Featured Products"}
        </h2>

        <p className="text-muted">
          {selectedCategory
            ? `Explore our ${selectedCategory.toLowerCase()} collection.`
            : "Discover fresh picks for your everyday needs."}
        </p>

        {search && (
          <p className="mb-2">
            Searching for: <strong>{searchText.trim()}</strong>
          </p>
        )}

        {!loading && !error && (
          <small className="text-muted">
            {filteredProducts.length} product
            {filteredProducts.length !== 1 ? "s" : ""} found
          </small>
        )}
      </div>

      {loading && (
        <div className="text-center py-5" role="status">
          <div className="spinner-border text-success" aria-hidden="true" />

          <p className="text-muted mt-2">Loading products...</p>
        </div>
      )}

      {!loading && error && (
        <div className="alert alert-warning" role="alert">
          {error}

          <button
            type="button"
            className="btn btn-sm btn-outline-success ms-3"
            onClick={() => setRetryCount((previous) => previous + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && filteredProducts.length === 0 && (
        <div className="text-center py-5">
          <i className="bi bi-basket3 display-4 text-muted" />

          <h5 className="mt-3">No products found</h5>

          <p className="text-muted">
            Try another search or choose a different category.
          </p>
        </div>
      )}

      {!loading && !error && filteredProducts.length > 0 && (
        <div className="products-grid">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product._id}
              product={product}
              cartItems={cartItems}
              addToCart={addToCart}
              increaseQuantity={increaseQuantity}
              decreaseQuantity={decreaseQuantity}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default Products;
