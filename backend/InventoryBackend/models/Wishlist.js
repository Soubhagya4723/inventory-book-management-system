const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Wishlist = sequelize.define('Wishlist', {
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
    books: {
        type: DataTypes.JSONB,
        defaultValue: [],
    }
}, {
    timestamps: true,
});

module.exports = Wishlist;
