const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Settlement = sequelize.define('Settlement', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    vendorId: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    vendorName: {
        type: DataTypes.STRING,
        defaultValue: '',
    },
    amount: {
        type: DataTypes.FLOAT,
        allowNull: false,
    },
    period: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    note: {
        type: DataTypes.STRING,
        defaultValue: '',
    },
    settledBy: {
        type: DataTypes.STRING,
        defaultValue: '',
    },
    settledAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
    }
}, {
    timestamps: true,
});

module.exports = Settlement;
