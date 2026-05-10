const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Book = sequelize.define('Book', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    bookTitle: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    authorName: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    imageURL: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    category: {
        type: DataTypes.ENUM(
            'Fiction', 'Non-fiction', 'Mystery', 'Programming', 'Science fiction',
            'Fantasy', 'Horror', 'Biography', 'Autobiography', 'History',
            'Self-help', 'Business', 'Memoir', 'Poetry', "Children's books",
            'Travel', 'Religion and spirituality', 'Science', 'Art and design', 'Other'
        ),
        defaultValue: 'Fiction',
    },
    bookDescription: {
        type: DataTypes.TEXT,
        allowNull: false,
    },
    bookPDFURL: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    price: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
    },
    costPrice: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
    },
    rating: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
    },
    ratingCount: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
    },
    stock: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
    },
    lowStockThreshold: {
        type: DataTypes.INTEGER,
        defaultValue: 5,
    },
    tags: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: [],
    },
    galleryImages: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: [],
    },
    // Vendor will be a foreign key, handled by associations
}, {
    timestamps: true,
});

module.exports = Book;
