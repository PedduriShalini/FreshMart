import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import TopBar from "./topbar";
import Footer from "./footer";
import SidebarProducts from "./sidebarforproducts";
import { useCart } from "../context/CartContext";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const categoryAliases = {
  "dairy, bread & eggs": ["dairy, bread & eggs", "dairy", "bread", "eggs"],
  "snacks & munchies": ["snacks & munchies", "snacks", "munchies"],
  "fruits & vegetables": [
    "fruits & vegetables",
    "fruits",
    "vegetables",
    "fruit",
    "veggies",
  ],
  "cold drinks & juices": [
    "cold drinks & juices",
    "cold drinks",
    "drinks",
    "juices",
    "beverages",
  ],
  "breakfast & instant food": [
    "breakfast & instant food",
    "breakfast",
    "instant food",
  ],
  "bakery & biscuits": ["bakery & biscuits", "bakery", "biscuits"],
  "chicken, meat & fish": [
    "chicken, meat & fish",
    "chicken",
    "meat",
    "fish",
    "seafood",
  ],
  "tea, coffee & drinks": ["tea, coffee & drinks", "tea", "coffee"],
};

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function matchesCategory(productCategory, selectedCategory) {
  const selected = normalize(selectedCategory);
  const product = normalize(productCategory);

  if (!selected) {
    return true;
  }

  const aliases = categoryAliases[selected] || [selected];

  return aliases.some((alias) => {
    const normalizedAlias = normalize(alias);

    return product === normalizedAlias || product.includes(normalizedAlias);
  });
}

function formatPrice(price) {
  return Number(price || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getPackageOptions(product) {
  return Array.isArray(product.packageOptions) ? product.packageOptions : [];
}

function getSelectedPackage(product, selectedId) {
  const options = getPackageOptions(product);

  if (options.length === 0) {
    return null;
  }

  return (
    options.find((option) => String(option._id) === String(selectedId)) ||
    options[0]
  );
}

function getPriceDetails(product, selectedPackage) {
  const originalPrice = Number(
    selectedPackage ? selectedPackage.price : product.price,
  );

  const discountPercent = Number(product.discountPercent) || 0;

  const discountedPrice = Number(
    selectedPackage
      ? (selectedPackage.discountedPrice ?? originalPrice)
      : (product.discountedPrice ?? originalPrice),
  );

  return {
    originalPrice,
    discountPercent,
    discountedPrice,
  };
}

function ShopProductCard({
  product,
  cartItems,
  addToCart,
  increaseQuantity,
  decreaseQuantity,
}) {
  const packageOptions = getPackageOptions(product);

  const [selectedPackageId, setSelectedPackageId] = useState(
    packageOptions[0]?._id ? String(packageOptions[0]._id) : "",
  );

  const selectedPackage = getSelectedPackage(product, selectedPackageId);

  const activePackageId = selectedPackage ? String(selectedPackage._id) : null;

  const cartKey = `${product._id}:${activePackageId || "standard"}`;

  const cartItem = cartItems.find((item) => item.cartKey === cartKey);

  const stock =
    Number(selectedPackage ? selectedPackage.stock : product.stock) || 0;

  const { originalPrice, discountPercent, discountedPrice } = getPriceDetails(
    product,
    selectedPackage,
  );

  const packageLabel = selectedPackage
    ? `${selectedPackage.size} ${selectedPackage.unit}`
    : "";

  function handleAdd() {
    addToCart(product, activePackageId);
  }

  return (
    <div className="card mb-4 p-3 shadow-sm border-0" key={product._id}>
      <div className="row align-items-center g-3">
        <div className="col-12 col-sm-4 col-md-3 text-center">
          <Link to={`/product?id=${product._id}`}>
            <img
              src={product.image || "/images/products/product-img-1.jpg"}
              className="img-fluid"
              style={{
                height: "170px",
                width: "100%",
                objectFit: "contain",
              }}
              alt={product.name || "Product"}
              loading="lazy"
            />
          </Link>
        </div>

        <div className="col-12 col-sm-8 col-md-6">
          <small className="text-muted">{product.category}</small>

          <Link
            to={`/product?id=${product._id}`}
            className="text-decoration-none text-dark"
          >
            <h5 className="mt-2">{product.name}</h5>
          </Link>

          {product.description && (
            <p className="text-muted mb-2">{product.description}</p>
          )}

          {packageOptions.length > 0 && (
            <div className="mb-3">
              <label
                htmlFor={`package-${product._id}`}
                className="form-label small fw-semibold mb-1"
              >
                Select Package Size
              </label>

              <select
                id={`package-${product._id}`}
                className="form-select form-select-sm"
                value={activePackageId || ""}
                onChange={(event) => setSelectedPackageId(event.target.value)}
                style={{ maxWidth: "220px" }}
              >
                {packageOptions.map((option) => (
                  <option key={option._id} value={String(option._id)}>
                    {option.size} {option.unit}
                    {" — "}₹
                    {formatPrice(option.discountedPrice ?? option.price)}
                    {Number(option.stock) <= 0 ? " (Out of Stock)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
            <h5 className="fw-bold text-success mb-0">
              ₹{formatPrice(discountedPrice)}
            </h5>

            {discountPercent > 0 && (
              <>
                <span className="text-muted text-decoration-line-through">
                  ₹{formatPrice(originalPrice)}
                </span>

                <span className="badge bg-success">{discountPercent}% OFF</span>
              </>
            )}
          </div>

          {packageLabel && (
            <p className="small text-muted mb-1">Price for {packageLabel}</p>
          )}

          <small className={stock > 0 ? "text-success" : "text-danger"}>
            {stock > 0 ? `In Stock (${stock} available)` : "Out of Stock"}
          </small>
        </div>

        <div className="col-12 col-md-3 text-md-end">
          {!cartItem ? (
            <button
              type="button"
              className="btn btn-success"
              disabled={stock <= 0}
              onClick={handleAdd}
              aria-label={`Add ${product.name} ${packageLabel || ""} to cart`}
            >
              <i className="bi bi-plus-lg me-1"></i>
              Add
            </button>
          ) : (
            <div className="d-flex justify-content-md-end align-items-center gap-2">
              <button
                type="button"
                className="btn btn-success btn-sm"
                onClick={() => decreaseQuantity(cartKey)}
                aria-label={`Decrease ${product.name} ${
                  packageLabel || ""
                } quantity`}
              >
                −
              </button>

              <span className="fw-semibold">{cartItem.quantity}</span>

              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={cartItem.quantity >= stock}
                onClick={() => increaseQuantity(cartKey)}
                aria-label={`Increase ${product.name} ${
                  packageLabel || ""
                } quantity`}
              >
                +
              </button>
            </div>
          )}

          {cartItem && packageLabel && (
            <p className="small text-muted mt-2 mb-0">
              {packageLabel} selected
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ShopProducts() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get("category") || "",
  );

  const [searchText, setSearchText] = useState("");
  const [selectedStore, setSelectedStore] = useState("All Stores");
  const [maxPrice, setMaxPrice] = useState(5000);

  const { cartItems, addToCart, increaseQuantity, decreaseQuantity } =
    useCart();

  // Keep the category filter synchronized with the URL.
  useEffect(() => {
    setSelectedCategory(searchParams.get("category") || "");
  }, [searchParams]);

  // Fetch products from FreshMart's backend.
  useEffect(() => {
    let cancelled = false;

    async function fetchProducts() {
      setLoading(true);

      try {
        const response = await fetch(`${API_URL}/api/products`);

        if (!response.ok) {
          throw new Error("Failed to load products.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected product data received.");
        }

        if (!cancelled) {
          setProducts(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Error loading shop products:", err);
          setError("Unable to load products. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleCategoryChange(category) {
    setSelectedCategory(category);

    if (category) {
      setSearchParams({ category });
    } else {
      setSearchParams({});
    }
  }

  function clearFilters() {
    setSelectedCategory("");
    setSearchText("");
    setSelectedStore("All Stores");
    setMaxPrice(5000);
    setSearchParams({});
  }

  const filteredProducts = useMemo(() => {
    const query = normalize(searchText);

    return products.filter((product) => {
      const productCategory = normalize(product.category);

      const categoryMatch = matchesCategory(productCategory, selectedCategory);

      const searchMatch =
        !query ||
        normalize(product.name).includes(query) ||
        productCategory.includes(query) ||
        normalize(product.description).includes(query);

      const productStore = normalize(product.store || product.storeName);

      const storeMatch =
        selectedStore === "All Stores" ||
        productStore === normalize(selectedStore);

      // A product matches the price filter if at least
      // one of its package sizes is within the limit.
      const packageOptions = getPackageOptions(product);

      const availablePrices =
        packageOptions.length > 0
          ? packageOptions.map((option) =>
              Number(option.discountedPrice ?? option.price),
            )
          : [Number(product.discountedPrice ?? product.price)];

      const priceMatch = availablePrices.some(
        (price) => Number.isFinite(price) && price >= 0 && price <= maxPrice,
      );

      return categoryMatch && searchMatch && storeMatch && priceMatch;
    });
  }, [products, selectedCategory, searchText, selectedStore, maxPrice]);

  return (
    <>
      <TopBar />

      <div className="container mt-5">
        <div className="row g-4">
          <div className="col-12 col-lg-3">
            <SidebarProducts
              selectedCategory={selectedCategory}
              setSelectedCategory={handleCategoryChange}
              searchText={searchText}
              setSearchText={setSearchText}
              selectedStore={selectedStore}
              setSelectedStore={setSelectedStore}
              maxPrice={maxPrice}
              setMaxPrice={setMaxPrice}
            />
          </div>

          <div className="col-12 col-lg-9">
            <div
              className="rounded p-4 p-md-5 mb-4"
              style={{ backgroundColor: "#f1f5f2" }}
            >
              <h2>Shop Products</h2>

              <p className="text-muted mb-0">
                Find your everyday essentials at FreshMart.
              </p>
            </div>

            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
              <p className="mb-0">
                {loading
                  ? "Loading products..."
                  : `${filteredProducts.length} Products found`}
              </p>

              <button
                type="button"
                className="btn btn-outline-success btn-sm"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </div>

            {error && (
              <div className="alert alert-danger" role="alert">
                {error}
              </div>
            )}

            {loading && (
              <div className="text-center py-5" role="status">
                <div
                  className="spinner-border text-success"
                  aria-hidden="true"
                ></div>

                <p className="text-muted mt-2">Loading products...</p>
              </div>
            )}

            {!loading && !error && filteredProducts.length === 0 && (
              <div className="alert alert-light border">
                No products match your filters. Try changing or clearing your
                filters.
              </div>
            )}

            {!loading &&
              !error &&
              filteredProducts.map((product) => (
                <ShopProductCard
                  key={product._id}
                  product={product}
                  cartItems={cartItems}
                  addToCart={addToCart}
                  increaseQuantity={increaseQuantity}
                  decreaseQuantity={decreaseQuantity}
                />
              ))}
          </div>
        </div>
      </div>

      <Footer />
    </>
  );
}

export default ShopProducts;
