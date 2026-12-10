
const express = require("express");
const mongoose = require("mongoose");

const Order = require("../models/Order");
const Product = require("../models/Product");

const {
  verifyToken,
  verifyAdmin,
} = require("../middleware/authMiddleware");

const router = express.Router();

// =====================================================
// HELPERS: DISCOUNTS AND PRICING
// =====================================================

const roundPrice = (amount) => {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
};

const getDiscountPercent = (category) => {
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
};

const calculatePrice = (originalPrice, category) => {
  const discountPercent = getDiscountPercent(category);

  const discountAmount = roundPrice(
    originalPrice * discountPercent / 100
  );

  const price = roundPrice(originalPrice - discountAmount);

  return {
    originalPrice,
    discountPercent,
    discountAmount,
    price,
  };
};

// =====================================================
// HELPER: RESTORE STOCK WHEN AN ORDER IS CANCELLED
// Must be called inside a MongoDB transaction.
// =====================================================

const restoreOrderStock = async (order, session) => {
  for (const item of order.items) {
    const quantity = Number(item.quantity);

    if (item.packageOptionId) {
      await Product.updateOne(
        {
          _id: item.product,
          "packageOptions._id": item.packageOptionId,
        },
        {
          $inc: {
            "packageOptions.$.stock": quantity,
          },
        },
        { session }
      );
    } else {
      await Product.updateOne(
        { _id: item.product },
        {
          $inc: {
            stock: quantity,
          },
        },
        { session }
      );
    }
  }
};

// =====================================================
// 1. CUSTOMER: CREATE ORDER
// POST /api/orders
// =====================================================

router.post("/", verifyToken, async (req, res) => {
  const {
    items,
    deliveryAddress,
    paymentMethod = "COD",
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "Your cart is empty.",
    });
  }

  const requiredAddressFields = [
    "name",
    "phone",
    "address",
    "city",
    "state",
    "pincode",
  ];

  if (
    !deliveryAddress ||
    requiredAddressFields.some(
      (field) =>
        typeof deliveryAddress[field] !== "string" ||
        !deliveryAddress[field].trim()
    )
  ) {
    return res.status(400).json({
      message: "Please provide a complete delivery address.",
    });
  }

  if (
    !/^[6-9]\d{9}$/.test(deliveryAddress.phone.trim())
  ) {
    return res.status(400).json({
      message: "Enter a valid 10-digit mobile number.",
    });
  }

  if (!/^\d{6}$/.test(deliveryAddress.pincode.trim())) {
    return res.status(400).json({
      message: "Enter a valid 6-digit PIN code.",
    });
  }

  if (paymentMethod !== "COD") {
    return res.status(400).json({
      message: "Only Cash on Delivery is currently supported.",
    });
  }

  // Combine duplicate entries for the SAME product and package.
  const quantities = new Map();

  for (const item of items) {
    const productId = item.product || item.productId;
    const packageOptionId =
      item.packageOptionId || null;

    const quantity = Number(item.quantity);

    if (
      !mongoose.isValidObjectId(productId) ||
      (packageOptionId &&
        !mongoose.isValidObjectId(packageOptionId)) ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return res.status(400).json({
        message: "Invalid product, package, or quantity.",
      });
    }

    const key = `${productId}:${packageOptionId || "standard"}`;

    if (quantities.has(key)) {
      quantities.get(key).quantity += quantity;
    } else {
      quantities.set(key, {
        productId: String(productId),
        packageOptionId: packageOptionId
          ? String(packageOptionId)
          : null,
        quantity,
      });
    }
  }

  const session = await mongoose.startSession();

  try {
    let createdOrder;

    // Transaction ensures stock updates and order creation
    // either succeed together or are rolled back together.
    await session.withTransaction(async () => {
      const orderItems = [];
      let subtotal = 0;

      for (const cartItem of quantities.values()) {
        const {
          productId,
          packageOptionId,
          quantity,
        } = cartItem;

        const product = await Product.findById(productId)
          .session(session);

        if (!product) {
          const error = new Error(
            "A product in your cart could not be found."
          );
          error.statusCode = 404;
          throw error;
        }

        const hasPackages =
          Array.isArray(product.packageOptions) &&
          product.packageOptions.length > 0;

        let originalPrice;
        let size = null;
        let unit = null;

        if (hasPackages) {
          if (!packageOptionId) {
            const error = new Error(
              `Please select a package size for ${product.name}.`
            );
            error.statusCode = 400;
            throw error;
          }

          const selectedPackage =
            product.packageOptions.id(packageOptionId);

          if (!selectedPackage) {
            const error = new Error(
              `Selected package is unavailable for ${product.name}.`
            );
            error.statusCode = 400;
            throw error;
          }

          originalPrice = Number(selectedPackage.price);
          size = Number(selectedPackage.size);
          unit = selectedPackage.unit;

          if (selectedPackage.stock < quantity) {
            const error = new Error(
              `Insufficient stock for ${product.name} (${size} ${unit}).`
            );
            error.statusCode = 400;
            throw error;
          }

          const stockUpdate = await Product.updateOne(
            {
              _id: productId,
              packageOptions: {
                $elemMatch: {
                  _id: selectedPackage._id,
                  stock: { $gte: quantity },
                },
              },
            },
            {
              $inc: {
                "packageOptions.$.stock": -quantity,
              },
            },
            { session }
          );

          if (stockUpdate.modifiedCount !== 1) {
            const error = new Error(
              `Stock changed for ${product.name}. Please try again.`
            );
            error.statusCode = 409;
            throw error;
          }
        } else {
          if (packageOptionId) {
            const error = new Error(
              `Invalid package selection for ${product.name}.`
            );
            error.statusCode = 400;
            throw error;
          }

          originalPrice = Number(product.price);

          if (Number(product.stock) < quantity) {
            const error = new Error(
              `Insufficient stock for ${product.name}.`
            );
            error.statusCode = 400;
            throw error;
          }

          const stockUpdate = await Product.updateOne(
            {
              _id: productId,
              stock: { $gte: quantity },
            },
            {
              $inc: { stock: -quantity },
            },
            { session }
          );

          if (stockUpdate.modifiedCount !== 1) {
            const error = new Error(
              `Stock changed for ${product.name}. Please try again.`
            );
            error.statusCode = 409;
            throw error;
          }
        }

        if (
          !Number.isFinite(originalPrice) ||
          originalPrice < 0
        ) {
          const error = new Error(
            `Invalid price for ${product.name}.`
          );
          error.statusCode = 400;
          throw error;
        }

        const pricing = calculatePrice(
          originalPrice,
          product.category
        );

        subtotal += pricing.price * quantity;

        orderItems.push({
          product: product._id,
          name: product.name,
          packageOptionId,
          size,
          unit,
          originalPrice: pricing.originalPrice,
          discountPercent: pricing.discountPercent,
          discountAmount: pricing.discountAmount,
          price: pricing.price,
          quantity,
        });
      }

      subtotal = roundPrice(subtotal);

      const deliveryCharge = subtotal >= 500 ? 0 : 40;
      const tax = roundPrice(subtotal * 0.05);
      const totalAmount = roundPrice(
        subtotal + deliveryCharge + tax
      );

      const orders = await Order.create(
        [
          {
            user: req.user.id,
            items: orderItems,
            deliveryAddress: {
              name: deliveryAddress.name.trim(),
              phone: deliveryAddress.phone.trim(),
              address: deliveryAddress.address.trim(),
              city: deliveryAddress.city.trim(),
              state: deliveryAddress.state.trim(),
              pincode: deliveryAddress.pincode.trim(),
            },
            paymentMethod: "COD",
            subtotal,
            deliveryCharge,
            tax,
            totalAmount,
            status: "Placed",
          },
        ],
        { session }
      );

      createdOrder = orders[0];
    });

    return res.status(201).json({
      message: "Order placed successfully.",
      order: createdOrder,
    });
  } catch (error) {
    console.error("Create order error:", error);

    return res.status(error.statusCode || 500).json({
      message:
        error.statusCode
          ? error.message
          : "Unable to place your order. Please try again.",
    });
  } finally {
    await session.endSession();
  }
});

// =====================================================
// 2. CUSTOMER: GET MY ORDERS
// GET /api/orders/my-orders
// =====================================================

router.get("/my-orders", verifyToken, async (req, res) => {
  try {
    const orders = await Order.find({
      user: req.user.id,
    }).sort({ createdAt: -1 });

    return res.json(orders);
  } catch (error) {
    console.error("Fetch customer orders error:", error);

    return res.status(500).json({
      message: "Unable to fetch your orders.",
    });
  }
});

// =====================================================
// 3. CUSTOMER: CANCEL ORDER
// PATCH /api/orders/:id/cancel
// =====================================================

router.patch("/:id/cancel", verifyToken, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      message: "Invalid order ID.",
    });
  }

  if (req.user.role === "admin") {
    return res.status(403).json({
      message: "Administrators cannot use customer cancellation.",
    });
  }

  const session = await mongoose.startSession();

  try {
    let cancelledOrder;

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: id,
        user: req.user.id,
      }).session(session);

      if (!order) {
        const error = new Error("Order not found.");
        error.statusCode = 404;
        throw error;
      }

      if (!["Placed", "Processing"].includes(order.status)) {
        const error = new Error(
          "This order can no longer be cancelled."
        );
        error.statusCode = 400;
        throw error;
      }

      const updated = await Order.updateOne(
        {
          _id: id,
          status: order.status,
        },
        {
          $set: {
            status: "Cancelled",
            cancelledAt: new Date(),
          },
        },
        { session }
      );

      if (updated.modifiedCount !== 1) {
        const error = new Error(
          "Order status changed. Please try again."
        );
        error.statusCode = 409;
        throw error;
      }

      await restoreOrderStock(order, session);

      cancelledOrder = await Order.findById(id)
        .session(session);
    });

    return res.json({
      message: "Order cancelled successfully.",
      order: cancelledOrder,
    });
  } catch (error) {
    console.error("Cancel order error:", error);

    return res.status(error.statusCode || 500).json({
      message:
        error.statusCode
          ? error.message
          : "Unable to cancel the order.",
    });
  } finally {
    await session.endSession();
  }
});

// =====================================================
// 4. ADMIN: GET ALL ORDERS
// GET /api/orders
// =====================================================

router.get("/", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    return res.json(orders);
  } catch (error) {
    console.error("Fetch all orders error:", error);

    return res.status(500).json({
      message: "Unable to fetch orders.",
    });
  }
});

// =====================================================
// 5. ADMIN: UPDATE ORDER STATUS
// PATCH /api/orders/:id/status
// =====================================================

router.patch(
  "/:id/status",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = [
      "Placed",
      "Processing",
      "Shipped",
      "Delivered",
      "Cancelled",
    ];

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid order ID.",
      });
    }

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid order status.",
      });
    }

    const session = await mongoose.startSession();

    try {
      let updatedOrder;

      await session.withTransaction(async () => {
        const order = await Order.findById(id)
          .session(session);

        if (!order) {
          const error = new Error("Order not found.");
          error.statusCode = 404;
          throw error;
        }

        if (
          order.status === "Cancelled" &&
          status !== "Cancelled"
        ) {
          const error = new Error(
            "A cancelled order cannot be reopened."
          );
          error.statusCode = 400;
          throw error;
        }

        if (
          order.status === "Delivered" &&
          status !== "Delivered"
        ) {
          const error = new Error(
            "A delivered order cannot be changed."
          );
          error.statusCode = 400;
          throw error;
        }

        const update = { status };

        if (status === "Shipped" && !order.shippedAt) {
          update.shippedAt = new Date();
        }

        if (status === "Delivered" && !order.deliveredAt) {
          update.deliveredAt = new Date();
        }

        if (status === "Cancelled" && !order.cancelledAt) {
          update.cancelledAt = new Date();
        }

        const result = await Order.updateOne(
          {
            _id: id,
            status: order.status,
          },
          { $set: update },
          { session }
        );

        if (result.matchedCount !== 1) {
          const error = new Error(
            "The order changed. Refresh and try again."
          );
          error.statusCode = 409;
          throw error;
        }

        if (
          status === "Cancelled" &&
          order.status !== "Cancelled"
        ) {
          await restoreOrderStock(order, session);
        }

        updatedOrder = await Order.findById(id)
          .populate("user", "name email")
          .session(session);
      });

      return res.json({
        message: "Order status updated successfully.",
        order: updatedOrder,
      });
    } catch (error) {
      console.error("Update order status error:", error);

      return res.status(error.statusCode || 500).json({
        message:
          error.statusCode
            ? error.message
            : "Unable to update order status.",
      });
    } finally {
      await session.endSession();
    }
  }
);

// =====================================================
// 6. ADMIN: ASSIGN RIDER AND DELIVERY ESTIMATE
// PATCH /api/orders/:id/delivery
// =====================================================

router.patch(
  "/:id/delivery",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { estimatedDeliveryAt, rider } = req.body;

      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
          message: "Invalid order ID.",
        });
      }

      const order = await Order.findById(id);

      if (!order) {
        return res.status(404).json({
          message: "Order not found.",
        });
      }

      if (["Cancelled", "Delivered"].includes(order.status)) {
        return res.status(400).json({
          message: "Delivery details cannot be changed for this order.",
        });
      }

      const update = {};

      if (estimatedDeliveryAt !== undefined) {
        if (estimatedDeliveryAt === "") {
          update.estimatedDeliveryAt = null;
        } else {
          const date = new Date(estimatedDeliveryAt);

          if (
            Number.isNaN(date.getTime()) ||
            date.getTime() <= Date.now()
          ) {
            return res.status(400).json({
              message: "Enter a valid future delivery date and time.",
            });
          }

          update.estimatedDeliveryAt = date;
        }
      }

      if (rider !== undefined) {
        if (
          !rider ||
          typeof rider !== "object" ||
          Array.isArray(rider)
        ) {
          return res.status(400).json({
            message: "Invalid rider details.",
          });
        }

        const name = String(rider.name || "").trim();
        const phone = String(rider.phone || "").trim();
        const vehicleNumber = String(
          rider.vehicleNumber || ""
        ).trim();

        if (!name && !phone && !vehicleNumber) {
          update.rider = {
            name: "",
            phone: "",
            vehicleNumber: "",
            assignedAt: null,
          };
        } else {
          if (!name || !/^[6-9]\d{9}$/.test(phone)) {
            return res.status(400).json({
              message: "Enter a rider name and valid mobile number.",
            });
          }

          update.rider = {
            name,
            phone,
            vehicleNumber,
            assignedAt: new Date(),
          };
        }
      }

      if (Object.keys(update).length === 0) {
        return res.status(400).json({
          message: "No delivery changes provided.",
        });
      }

      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: id,
          status: { $nin: ["Cancelled", "Delivered"] },
        },
        { $set: update },
        {
          new: true,
          runValidators: true,
        }
      ).populate("user", "name email");

      if (!updatedOrder) {
        return res.status(409).json({
          message: "Order status changed. Refresh and try again.",
        });
      }

      return res.json({
        message: "Delivery details updated successfully.",
        order: updatedOrder,
      });
    } catch (error) {
      console.error("Update delivery error:", error);

      return res.status(500).json({
        message: "Unable to update delivery details.",
      });
    }
  }
);

module.exports = router;
