
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const UNITS = ["g", "kg", "ml", "L", "piece", "pack"];

const createEmptyForm = () => ({
  name: "",
  category: "",
  price: "",
  stock: "0",
  image: "",
  description: "",
  featured: false,
  packageOptions: [],
});

const createEmptyPackage = () => ({
  size: "",
  unit: "g",
  price: "",
  stock: "0",
});

function getDiscountPercent(category) {
  const normalized = String(category || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");

  if (
    normalized.includes("fruitsandvegetables") ||
    normalized.includes("fruitandvegetable")
  ) {
    return 30;
  }

  if (
    normalized.includes("bakeryandbiscuits") ||
    normalized.includes("bakeryandbiscuit") ||
    normalized === "bakery"
  ) {
    return 25;
  }

  return 0;
}

function calculateDiscountedPrice(price, percent) {
  const original = Number(price);

  if (!Number.isFinite(original) || original < 0) {
    return 0;
  }

  const discount = Math.round(
    (original * percent / 100 + Number.EPSILON) * 100
  ) / 100;

  return Math.round(
    (original - discount + Number.EPSILON) * 100
  ) / 100;
}

function AdminProducts() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [searchText, setSearchText] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [formData, setFormData] = useState(createEmptyForm);

  const discountPercent = getDiscountPercent(formData.category);

  function getToken() {
    return localStorage.getItem("freshmartToken");
  }

  function getAuthHeaders(includeJson = false) {
    const headers = {};

    if (includeJson) {
      headers["Content-Type"] = "application/json";
    }

    const token = getToken();

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return headers;
  }

  function handleUnauthorized(status) {
    if (status === 401) {
      localStorage.removeItem("freshmartToken");
      localStorage.removeItem("freshmartUser");

      navigate("/admin/login", { replace: true });
      return true;
    }

    return false;
  }

  async function loadProducts() {
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/products`);

      if (!response.ok) {
        throw new Error("Failed to load products.");
      }

      const data = await response.json();

      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }

  async function loadCategories() {
    setCategoriesLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/categories`);

      if (!response.ok) {
        throw new Error("Failed to load categories.");
      }

      const data = await response.json();

      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load categories.");
    } finally {
      setCategoriesLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
    loadCategories();
  }, []);

  const filteredProducts = products.filter((product) => {
    const search = searchText.trim().toLowerCase();

    const categoryName =
      typeof product.category === "string"
        ? product.category
        : product.category?.name || "";

    return (
      (product.name || "").toLowerCase().includes(search) ||
      categoryName.toLowerCase().includes(search)
    );
  });

  function handleInputChange(event) {
    const { name, value, type, checked } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function handlePackageChange(index, field, value) {
    setFormData((previous) => ({
      ...previous,
      packageOptions: previous.packageOptions.map((option, i) =>
        i === index
          ? { ...option, [field]: value }
          : option
      ),
    }));
  }

  function addPackageOption() {
    setFormData((previous) => ({
      ...previous,
      packageOptions: [
        ...previous.packageOptions,
        createEmptyPackage(),
      ],
    }));
  }

  function removePackageOption(index) {
    setFormData((previous) => ({
      ...previous,
      packageOptions: previous.packageOptions.filter(
        (_, i) => i !== index
      ),
    }));
  }

  function startAddProduct() {
    setEditingId(null);
    setFormData(createEmptyForm());
    setError("");
    setMessage("");
    setShowForm(true);
  }

  function startEditProduct(product) {
    const categoryName =
      typeof product.category === "string"
        ? product.category
        : product.category?.name || "";

    setEditingId(product._id);

    setFormData({
      name: product.name || "",
      category: categoryName,
      price: String(product.price ?? ""),
      stock: String(product.stock ?? 0),
      image: product.image || "",
      description: product.description || "",
      featured: Boolean(product.featured),

      packageOptions: Array.isArray(product.packageOptions)
        ? product.packageOptions.map((option) => ({
            _id: option._id,
            size: String(option.size ?? ""),
            unit: option.unit || "g",
            price: String(option.price ?? ""),
            stock: String(option.stock ?? 0),
          }))
        : [],
    });

    setError("");
    setMessage("");
    setShowForm(true);
  }

  function validatePackages() {
    const seen = new Set();

    for (
      let index = 0;
      index < formData.packageOptions.length;
      index += 1
    ) {
      const option = formData.packageOptions[index];

      const size = Number(option.size);
      const price = Number(option.price);
      const stock = Number(option.stock);

      if (
        String(option.size).trim() === "" ||
        !Number.isFinite(size) ||
        size <= 0
      ) {
        return `Package ${index + 1}: Enter a valid size greater than zero.`;
      }

      if (!UNITS.includes(option.unit)) {
        return `Package ${index + 1}: Select a valid unit.`;
      }

      if (
        String(option.price).trim() === "" ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        return `Package ${index + 1}: Enter a valid original price.`;
      }

      if (
        String(option.stock).trim() === "" ||
        !Number.isInteger(stock) ||
        stock < 0
      ) {
        return `Package ${index + 1}: Enter a valid whole-number stock quantity.`;
      }

      const key = `${size}:${option.unit}`;

      if (seen.has(key)) {
        return `Package ${index + 1}: This package size already exists.`;
      }

      seen.add(key);
    }

    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!getToken()) {
      setError("Please sign in again to manage products.");
      navigate("/admin/login", { replace: true });
      return;
    }

    if (categoriesLoading) {
      setError("Please wait while categories are loading.");
      return;
    }

    if (categories.length === 0) {
      setError("Create a category before adding a product.");
      return;
    }

    const selectedCategoryExists = categories.some(
      (category) => category.name === formData.category.trim()
    );

    const price = Number(formData.price);
    const stock = Number(formData.stock);

    if (
      !formData.name.trim() ||
      !selectedCategoryExists ||
      !formData.image.trim() ||
      formData.price.trim() === "" ||
      !Number.isFinite(price) ||
      price < 0 ||
      formData.stock.trim() === "" ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      setError(
        "Enter a valid product name, category, image, price, and whole-number stock quantity."
      );
      return;
    }

    const packageError = validatePackages();

    if (packageError) {
      setError(packageError);
      return;
    }

    const packageOptions = formData.packageOptions.map(
      (option) => {
        const cleanOption = {
          size: Number(option.size),
          unit: option.unit,
          price: Number(option.price),
          stock: Number(option.stock),
        };

        if (option._id) {
          cleanOption._id = option._id;
        }

        return cleanOption;
      }
    );

    const payload = {
      name: formData.name.trim(),
      category: formData.category.trim(),
      price,
      stock,
      image: formData.image.trim(),
      description: formData.description.trim(),
      featured: formData.featured,
      packageOptions,
    };

    setSaving(true);

    try {
      const url = editingId
        ? `${API_URL}/api/products/${editingId}`
        : `${API_URL}/api/products`;

      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (handleUnauthorized(response.status)) {
        return;
      }

      if (response.status === 403) {
        throw new Error(
          "Your account does not have administrator permission."
        );
      }

      if (!response.ok) {
        throw new Error(data.message || "Failed to save product.");
      }

      setMessage(
        editingId
          ? "Product updated successfully."
          : "Product created successfully."
      );

      setShowForm(false);
      setEditingId(null);
      setFormData(createEmptyForm());

      await loadProducts();
    } catch (err) {
      setError(err.message || "Unable to save product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"?`
    );

    if (!confirmed) {
      return;
    }

    setError("");
    setMessage("");

    if (!getToken()) {
      setError("Please sign in again to manage products.");
      navigate("/admin/login", { replace: true });
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/products/${product._id}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      const data = await response.json();

      if (handleUnauthorized(response.status)) {
        return;
      }

      if (response.status === 403) {
        throw new Error(
          "Your account does not have administrator permission."
        );
      }

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete product.");
      }

      setMessage("Product deleted successfully.");
      await loadProducts();
    } catch (err) {
      setError(err.message || "Unable to delete product.");
    }
  }

  function getProductPackages(product) {
    return Array.isArray(product.packageOptions)
      ? product.packageOptions
      : [];
  }

  function getProductStock(product) {
    const options = getProductPackages(product);

    if (options.length === 0) {
      return Number(product.stock) || 0;
    }

    return options.reduce(
      (total, option) => total + (Number(option.stock) || 0),
      0
    );
  }

  function getProductPrice(product) {
    const options = getProductPackages(product);

    if (options.length === 0) {
      return Number(
        product.discountedPrice ?? product.price
      ).toFixed(2);
    }

    const prices = options.map((option) =>
      Number(option.discountedPrice ?? option.price)
    );

    return Math.min(...prices).toFixed(2);
  }

  return (
    <div className="d-flex">
      <Sidebar />

      <main
        className="p-4"
        style={{
          marginLeft: "250px",
          width: "calc(100% - 250px)",
          minHeight: "100vh",
          backgroundColor: "#fff",
        }}
      >
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
          <div>
            <h2 className="fw-bold mb-1">Products</h2>
            <p className="text-muted mb-0">
              Manage FreshMart products, packages, discounts and inventory.
            </p>
          </div>

          <Link to="/admin" className="btn btn-outline-success">
            <i className="bi bi-arrow-left me-2"></i>
            Dashboard
          </Link>
        </div>

        <div className="card border-0 shadow-sm rounded-4 mb-4">
          <div className="card-body">
            <div className="row align-items-center g-3">
              <div className="col-md-6">
                <h5 className="mb-1">All Products</h5>
                <p className="text-muted mb-0">
                  {products.length} products in your database
                </p>
              </div>

              <div className="col-md-6">
                <div className="d-flex gap-2">
                  <input
                    type="search"
                    className="form-control"
                    placeholder="Search products or categories"
                    value={searchText}
                    onChange={(event) =>
                      setSearchText(event.target.value)
                    }
                  />

                  <button
                    type="button"
                    className="btn btn-success text-nowrap"
                    onClick={startAddProduct}
                  >
                    <i className="bi bi-plus-lg me-1"></i>
                    Add Product
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {message && (
          <div className="alert alert-success" role="status">
            {message}
          </div>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {showForm && (
          <div className="card border-0 shadow-sm rounded-4 mb-4">
            <div className="card-body p-4">
              <h5 className="fw-bold mb-4">
                {editingId ? "Edit Product" : "Create Product"}
              </h5>

              <form onSubmit={handleSubmit}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label">
                      Product Name *
                    </label>

                    <input
                      className="form-control"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">
                      Category *
                    </label>

                    <select
                      className="form-select"
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      required
                      disabled={
                        categoriesLoading ||
                        categories.length === 0
                      }
                    >
                      <option value="">
                        {categoriesLoading
                          ? "Loading categories..."
                          : categories.length === 0
                            ? "No categories available"
                            : "Select a category"}
                      </option>

                      {categories.map((category) => (
                        <option
                          key={category._id}
                          value={category.name}
                        >
                          {category.name}
                        </option>
                      ))}

                      {formData.category &&
                        !categories.some(
                          (category) =>
                            category.name === formData.category
                        ) && (
                          <option value={formData.category}>
                            {formData.category} (existing product)
                          </option>
                        )}
                    </select>

                    {categories.length === 0 &&
                      !categoriesLoading && (
                        <div className="form-text">
                          Add a category first.{" "}
                          <Link to="/admin/categories">
                            Manage categories
                          </Link>
                        </div>
                      )}
                  </div>

                  {discountPercent > 0 && (
                    <div className="col-12">
                      <div className="alert alert-success mb-0">
                        <strong>
                          {discountPercent}% automatic discount
                        </strong>{" "}
                        will apply to all packages in this category.
                        Save the original prices; FreshMart calculates
                        discounted prices automatically.
                      </div>
                    </div>
                  )}

                  <div className="col-md-4">
                    <label className="form-label">
                      Base Price (₹) *
                    </label>

                    <input
                      className="form-control"
                      type="number"
                      name="price"
                      value={formData.price}
                      onChange={handleInputChange}
                      min="0"
                      step="0.01"
                      required
                    />

                    <div className="form-text">
                      Used for products without package options.
                    </div>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">
                      Base Stock *
                    </label>

                    <input
                      className="form-control"
                      type="number"
                      name="stock"
                      value={formData.stock}
                      onChange={handleInputChange}
                      min="0"
                      step="1"
                      required
                    />

                    <div className="form-text">
                      Package-specific stock is managed below.
                    </div>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">
                      Image Path or URL *
                    </label>

                    <input
                      className="form-control"
                      name="image"
                      value={formData.image}
                      onChange={handleInputChange}
                      placeholder="/images/products/product-img-1.jpg"
                      required
                    />
                  </div>

                  <div className="col-12">
                    <label className="form-label">
                      Description
                    </label>

                    <textarea
                      className="form-control"
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      rows="3"
                    />
                  </div>

                  <div className="col-12">
                    <div className="form-check">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        name="featured"
                        id="featuredProduct"
                        checked={formData.featured}
                        onChange={handleInputChange}
                      />

                      <label
                        className="form-check-label"
                        htmlFor="featuredProduct"
                      >
                        Mark as a featured product
                      </label>
                    </div>
                  </div>

                  <div className="col-12">
                    <div className="border rounded-4 p-3 mt-2">
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                        <div>
                          <h5 className="fw-bold mb-1">
                            Package Sizes & Pricing
                          </h5>

                          <p className="text-muted small mb-0">
                            Add multiple sizes with separate prices
                            and stock quantities.
                          </p>
                        </div>

                        <button
                          type="button"
                          className="btn btn-outline-success"
                          onClick={addPackageOption}
                        >
                          <i className="bi bi-plus-lg me-1"></i>
                          Add Package
                        </button>
                      </div>

                      {formData.packageOptions.length === 0 ? (
                        <div className="alert alert-light border mb-0">
                          No package sizes added. This product will
                          use its base price and base stock.
                        </div>
                      ) : (
                        <div className="d-flex flex-column gap-3">
                          {formData.packageOptions.map(
                            (option, index) => {
                              const discounted =
                                calculateDiscountedPrice(
                                  option.price,
                                  discountPercent
                                );

                              return (
                                <div
                                  key={option._id || index}
                                  className="border rounded-3 p-3"
                                >
                                  <div className="d-flex justify-content-between align-items-center mb-3">
                                    <h6 className="fw-semibold mb-0">
                                      Package {index + 1}
                                    </h6>

                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-danger"
                                      onClick={() =>
                                        removePackageOption(index)
                                      }
                                    >
                                      <i className="bi bi-trash me-1"></i>
                                      Remove
                                    </button>
                                  </div>

                                  <div className="row g-3">
                                    <div className="col-md-3">
                                      <label className="form-label">
                                        Size *
                                      </label>

                                      <input
                                        type="number"
                                        className="form-control"
                                        min="0.001"
                                        step="any"
                                        placeholder="250"
                                        value={option.size}
                                        onChange={(event) =>
                                          handlePackageChange(
                                            index,
                                            "size",
                                            event.target.value
                                          )
                                        }
                                        required
                                      />
                                    </div>

                                    <div className="col-md-3">
                                      <label className="form-label">
                                        Unit *
                                      </label>

                                      <select
                                        className="form-select"
                                        value={option.unit}
                                        onChange={(event) =>
                                          handlePackageChange(
                                            index,
                                            "unit",
                                            event.target.value
                                          )
                                        }
                                      >
                                        {UNITS.map((unit) => (
                                          <option
                                            key={unit}
                                            value={unit}
                                          >
                                            {unit}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="col-md-3">
                                      <label className="form-label">
                                        Original Price (₹) *
                                      </label>

                                      <input
                                        type="number"
                                        className="form-control"
                                        min="0"
                                        step="0.01"
                                        placeholder="40"
                                        value={option.price}
                                        onChange={(event) =>
                                          handlePackageChange(
                                            index,
                                            "price",
                                            event.target.value
                                          )
                                        }
                                        required
                                      />
                                    </div>

                                    <div className="col-md-3">
                                      <label className="form-label">
                                        Stock *
                                      </label>

                                      <input
                                        type="number"
                                        className="form-control"
                                        min="0"
                                        step="1"
                                        value={option.stock}
                                        onChange={(event) =>
                                          handlePackageChange(
                                            index,
                                            "stock",
                                            event.target.value
                                          )
                                        }
                                        required
                                      />
                                    </div>

                                    {String(option.price).trim() !== "" &&
                                      Number(option.price) >= 0 && (
                                        <div className="col-12">
                                          <div className="bg-light rounded-3 p-3">
                                            <div className="d-flex justify-content-between flex-wrap gap-2">
                                              <span>
                                                Customer price for{" "}
                                                <strong>
                                                  {option.size || "—"}{" "}
                                                  {option.unit}
                                                </strong>
                                              </span>

                                              <div>
                                                {discountPercent > 0 && (
                                                  <>
                                                    <span className="text-decoration-line-through text-muted me-2">
                                                      ₹
                                                      {Number(
                                                        option.price
                                                      ).toFixed(2)}
                                                    </span>

                                                    <span className="badge bg-success me-2">
                                                      {discountPercent}% OFF
                                                    </span>
                                                  </>
                                                )}

                                                <strong className="text-success">
                                                  ₹{discounted.toFixed(2)}
                                                </strong>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="col-12 d-flex gap-2">
                    <button
                      type="submit"
                      className="btn btn-success"
                      disabled={
                        saving ||
                        categoriesLoading ||
                        categories.length === 0
                      }
                    >
                      {saving
                        ? "Saving..."
                        : editingId
                          ? "Save Changes"
                          : "Create Product"}
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      disabled={saving}
                      onClick={() => {
                        setShowForm(false);
                        setEditingId(null);
                        setFormData(createEmptyForm());
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="card border-0 shadow-sm rounded-4">
          <div className="card-body p-0">
            {loading ? (
              <p className="p-4 mb-0">Loading products...</p>
            ) : filteredProducts.length === 0 ? (
              <p className="p-4 mb-0">
                No matching products found.
              </p>
            ) : (
              <div className="table-responsive">
                <table className="table align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-4">Product</th>
                      <th>Category</th>
                      <th>Customer Price</th>
                      <th>Packages</th>
                      <th>Total Stock</th>
                      <th>Featured</th>
                      <th className="text-end pe-4">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredProducts.map((product) => {
                      const options =
                        getProductPackages(product);

                      const discount =
                        Number(product.discountPercent) ||
                        getDiscountPercent(product.category);

                      return (
                        <tr key={product._id}>
                          <td className="ps-4">
                            <div className="d-flex align-items-center gap-3">
                              <img
                                src={product.image}
                                alt={product.name}
                                style={{
                                  width: "55px",
                                  height: "55px",
                                  objectFit: "contain",
                                }}
                              />

                              <span className="fw-semibold">
                                {product.name}
                              </span>
                            </div>
                          </td>

                          <td>
                            {typeof product.category === "string"
                              ? product.category
                              : product.category?.name || "—"}
                          </td>

                          <td>
                            <div className="fw-semibold">
                              {options.length > 0
                                ? "From "
                                : ""}
                              ₹{getProductPrice(product)}
                            </div>

                            {discount > 0 && (
                              <span className="badge bg-success">
                                {discount}% OFF
                              </span>
                            )}
                          </td>

                          <td>
                            {options.length === 0 ? (
                              <span className="text-muted">
                                Standard
                              </span>
                            ) : (
                              <div className="d-flex flex-column gap-1">
                                {options.map((option) => (
                                  <span
                                    key={option._id}
                                    className="small"
                                  >
                                    {option.size} {option.unit}
                                    {" — "}₹
                                    {Number(
                                      option.discountedPrice ??
                                        option.price
                                    ).toFixed(2)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td>
                            {getProductStock(product)}
                          </td>

                          <td>
                            {product.featured ? (
                              <span className="badge bg-success">
                                Yes
                              </span>
                            ) : (
                              <span className="badge bg-secondary">
                                No
                              </span>
                            )}
                          </td>

                          <td className="text-end pe-4">
                            <div className="d-flex justify-content-end gap-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success"
                                onClick={() =>
                                  startEditProduct(product)
                                }
                              >
                                <i className="bi bi-pencil"></i>
                                <span className="ms-1">
                                  Edit
                                </span>
                              </button>

                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  handleDelete(product)
                                }
                              >
                                <i className="bi bi-trash"></i>
                                <span className="ms-1">
                                  Delete
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default AdminProducts;
