const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Order = sequelize.define('Order', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    user: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    items: {
        type: DataTypes.JSONB,
        defaultValue: [],
    },
    totalAmount: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    shippingAddressId: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    paymentStatus: {
        type: DataTypes.ENUM('Pending', 'Succeeded', 'Failed'),
        defaultValue: 'Pending',
    },
    orderStatus: {
        type: DataTypes.ENUM('Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'),
        defaultValue: 'Pending',
    },
    stripePaymentIntentId: {
        type: DataTypes.STRING,
        allowNull: true,
    }
}, {
    timestamps: true,
});

module.exports = Order;
