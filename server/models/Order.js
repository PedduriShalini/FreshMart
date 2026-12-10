
const mongoose = require("mongoose");

// Products purchased in an order
const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    name: {
      type: String,
      required: true,
    },

    // Selected package option from the product
    packageOptionId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Example: 250, 500, 1
    size: {
      type: Number,
      default: null,
      min: 0,
    },

    // Example: g, kg, ml, L, piece, pack
    unit: {
      type: String,
      enum: ["g", "kg", "ml", "L", "piece", "pack", null],
      default: null,
    },

    // Original unit price before discount
    originalPrice: {
      type: Number,
      min: 0,
      default: null,
    },

    // Discount percentage applied at purchase time
    discountPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    // Discount amount per unit
    discountAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Final unit price after discount
    // Keeping "price" preserves compatibility with existing order pages.
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

// Delivery rider details
const riderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    vehicleNumber: {
      type: String,
      trim: true,
      default: "",
    },

    assignedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

// Main order schema
const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "An order must contain at least one product.",
      },
    },

    deliveryAddress: {
      name: {
        type: String,
        required: true,
        trim: true,
      },

      phone: {
        type: String,
        required: true,
        trim: true,
      },

      address: {
        type: String,
        required: true,
        trim: true,
      },

      city: {
        type: String,
        required: true,
        trim: true,
      },

      state: {
        type: String,
        required: true,
        trim: true,
      },

      pincode: {
        type: String,
        required: true,
        trim: true,
      },
    },

    paymentMethod: {
      type: String,
      enum: ["COD"],
      default: "COD",
      required: true,
    },

    // Totals calculated by the backend
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    deliveryCharge: {
      type: Number,
      required: true,
      min: 0,
    },

    tax: {
      type: Number,
      required: true,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: [
        "Placed",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Placed",
    },

    // Delivery management
    estimatedDeliveryAt: {
      type: Date,
      default: null,
    },

    rider: {
      type: riderSchema,
      default: () => ({}),
    },

    shippedAt: {
      type: Date,
      default: null,
    },

    deliveredAt: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Order ||
  mongoose.model("Order", orderSchema);
