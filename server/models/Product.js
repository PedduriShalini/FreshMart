
const mongoose = require("mongoose");

// Package size and pricing options for each product
const packageOptionSchema = new mongoose.Schema(
  {
    size: {
      type: Number,
      required: true,
      min: 0.001,
    },

    unit: {
      type: String,
      required: true,
      enum: ["g", "kg", "ml", "L", "piece", "pack"],
    },

    // Original price before category discount
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    // Stock available for this package
    stock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { _id: true }
);

// Main product schema
const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    // Legacy price field for existing products
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    // Legacy stock field for existing products
    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    // New package options
    packageOptions: {
      type: [packageOptionSchema],
      default: [],
    },

    image: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      default: "",
    },

    featured: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Product ||
  mongoose.model("Product", productSchema);
