const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const StockActivity = sequelize.define('StockActivity', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    bookId: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    bookTitle: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    type: {
        type: DataTypes.ENUM('stock_in', 'stock_out'),
        allowNull: false,
    },
    quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    stockBefore: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    stockAfter: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    performedBy: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    note: {
        type: DataTypes.STRING,
        defaultValue: '',
    }
}, {
    timestamps: true,
});

module.exports = StockActivity;
