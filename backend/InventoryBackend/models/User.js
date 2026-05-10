const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const bcrypt = require('bcryptjs');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
            isEmail: true,
        },
    },
    password: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    role: {
        type: DataTypes.ENUM('user', 'vendor', 'admin'),
        defaultValue: 'user',
    },
    phone: {
        type: DataTypes.STRING,
        defaultValue: '',
    },
    vendorStatus: {
        type: DataTypes.ENUM('none', 'pending', 'approved', 'rejected'),
        defaultValue: 'none',
    },
    vendorDetails: {
        type: DataTypes.JSONB,
        defaultValue: {
            businessName: '',
            categories: [],
            estimatedStock: 0,
            description: '',
            phone: '',
        },
    },
}, {
    timestamps: true,
});

// Instance method: compare passwords
User.prototype.matchPassword = function (enteredPassword) {
    return bcrypt.compareSync(enteredPassword, this.password);
};

module.exports = User;
