const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Cart = sequelize.define('Cart', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    user: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
    },
    items: {
        type: DataTypes.JSONB,
        defaultValue: [],
    },
}, {
    timestamps: true,
});

module.exports = Cart;
