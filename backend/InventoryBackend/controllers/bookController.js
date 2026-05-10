const Book = require('../models/Book');
const { logStockActivity } = require('./stockActivityController');
const { Op } = require('sequelize');

// @desc    Get all books (optionally filter by category)
const getAllBooks = async (req, res, next) => {
    try {
        const where = {};
        if (req.query.category) {
            where.category = req.query.category;
        }
        const books = await Book.findAll({
            where,
            order: [['createdAt', 'DESC']]
        });
        const formattedBooks = books.map(book => ({
            ...book.toJSON(),
            _id: book.id
        }));
        res.json(formattedBooks);
    } catch (error) {
        next(error);
    }
};

// @desc    Get a single book by ID
const getBookById = async (req, res, next) => {
    try {
        const book = await Book.findByPk(req.params.id);
        if (!book) {
            res.status(404);
            throw new Error('Book not found');
        }
        res.json({
            ...book.toJSON(),
            _id: book.id
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Upload / create a new book
const createBook = async (req, res, next) => {
    try {
        const bookData = { ...req.body };
        if (req.user && req.user.role === 'vendor') {
            bookData.vendorId = req.user.id;
        } else {
            bookData.vendorId = null;
        }
        
        const book = await Book.create(bookData);

        if (book.stock > 0) {
            await logStockActivity({
                bookId:      book.id,
                bookTitle:   book.bookTitle,
                type:        'stock_in',
                quantity:    book.stock,
                stockBefore: 0,
                stockAfter:  book.stock,
                performedBy: req.user?.email || req.user?.id || 'system',
                note:        'Initial stock on book creation',
            });
        }

        res.status(201).json(book);
    } catch (error) {
        next(error);
    }
};

// @desc    Update a book by ID
const updateBook = async (req, res, next) => {
    try {
        const existing = await Book.findByPk(req.params.id);
        if (!existing) { res.status(404); throw new Error('Book not found'); }
        
        if (req.user.role === 'vendor' && String(existing.vendorId) !== String(req.user.id)) {
            res.status(403); throw new Error('Access denied: You can only edit your own books');
        }
        
        await existing.update(req.body);
        res.json(existing);
    } catch (error) {
        next(error);
    }
};

// @desc    Delete a book by ID
const deleteBook = async (req, res, next) => {
    try {
        const book = await Book.findByPk(req.params.id);
        if (!book) { res.status(404); throw new Error('Book not found'); }
        
        if (req.user.role === 'vendor' && String(book.vendorId) !== String(req.user.id)) {
            res.status(403); throw new Error('Access denied: You can only delete your own books');
        }
        
        await book.destroy();
        res.json({ message: 'Book deleted successfully', id: req.params.id });
    } catch (error) {
        next(error);
    }
};

// @desc    Update book stock and/or low-stock threshold
const updateBookStock = async (req, res, next) => {
    try {
        const { stock, lowStockThreshold } = req.body;
        const book = await Book.findByPk(req.params.id);
        if (!book) { res.status(404); throw new Error('Book not found'); }

        const isVendorBook = book.vendorId !== null && book.vendorId !== undefined;
        const userRole = req.user.role;

        if (userRole === 'admin' && isVendorBook) {
            res.status(403);
            throw new Error('Admins cannot manage stock for vendor-owned books.');
        }

        if (userRole === 'vendor' && String(book.vendorId) !== String(req.user.id)) {
            res.status(403);
            throw new Error('Access denied: You can only manage stock for your own books.');
        }

        const stockBefore = book.stock ?? 0;
        const updateFields = {};
        if (stock !== undefined) updateFields.stock = Math.max(0, Number(stock));
        if (lowStockThreshold !== undefined) updateFields.lowStockThreshold = Math.max(1, Number(lowStockThreshold));

        await book.update(updateFields);

        const stockAfter = book.stock;
        const qty = Math.abs(stockAfter - stockBefore);
        const performedBy = req.user?.email || req.user?.id || 'unknown';
        const roleLabel = userRole === 'vendor' ? 'Vendor restock' : 'Admin restock';

        if (qty > 0) {
            await logStockActivity({
                bookId: book.id,
                bookTitle: book.bookTitle,
                type: stockAfter >= stockBefore ? 'stock_in' : 'stock_out',
                quantity: qty,
                stockBefore,
                stockAfter,
                performedBy,
                note: `${roleLabel} by ${performedBy}`,
            });
        }

        const isLowStock = book.stock <= book.lowStockThreshold;
        res.json({ ...book.get({ plain: true }), isLowStock });
    } catch (error) {
        next(error);
    }
};

// get only books owned by the logged-in vendor
const getMyBooks = async (req, res, next) => {
    try {
        const books = await Book.findAll({
            where: { vendorId: req.user.id },
            order: [['createdAt', 'DESC']]
        });
        const formattedBooks = books.map(book => ({
            ...book.toJSON(),
            _id: book.id
        }));
        res.json(formattedBooks);
    } catch (error) {
        next(error);
    }
};

// get books at or below threshold (admin: all, vendor: own)
const getLowStockBooks = async (req, res, next) => {
    try {
        const where = {
            stock: { [Op.lte]: col('lowStockThreshold') }
        };
        if (req.user.role === 'vendor') {
            where.vendorId = req.user.id;
        }
        const books = await Book.findAll({
            where,
            attributes: ['id', 'bookTitle', 'stock', 'lowStockThreshold', 'imageURL', 'vendorId', 'category'],
            order: [['stock', 'ASC']]
        });
        const formattedBooks = books.map(book => ({
            ...book.toJSON(),
            _id: book.id
        }));
        res.json(formattedBooks);
    } catch (error) {
        next(error);
    }
};

// returns total cost value, total retail value, and per-category breakdown
const getInventoryValuation = async (req, res, next) => {
    try {
        const books = await Book.findAll({ attributes: ['category', 'stock', 'price', 'costPrice', 'bookTitle'] });

        let totalCostValue = 0;
        let totalRetailValue = 0;
        const categoryMap = {};

        for (const book of books) {
            const cost   = (book.costPrice || 0) * (book.stock || 0);
            const retail = (book.price     || 0) * (book.stock || 0);
            totalCostValue   += cost;
            totalRetailValue += retail;

            if (!categoryMap[book.category]) {
                categoryMap[book.category] = { category: book.category, bookCount: 0, totalStock: 0, costValue: 0, retailValue: 0 };
            }
            categoryMap[book.category].bookCount++;
            categoryMap[book.category].totalStock  += book.stock || 0;
            categoryMap[book.category].costValue   += cost;
            categoryMap[book.category].retailValue += retail;
        }

        const byCategory = Object.values(categoryMap).sort((a, b) => b.retailValue - a.retailValue);

        res.json({
            totalBooks:       books.length,
            totalCostValue:   parseFloat(totalCostValue.toFixed(2)),
            totalRetailValue: parseFloat(totalRetailValue.toFixed(2)),
            potentialProfit:  parseFloat((totalRetailValue - totalCostValue).toFixed(2)),
            byCategory,
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Rate a book (only buyers with a delivered order)
const rateBook = async (req, res, next) => {
    try {
        const { rating } = req.body;
        const star = Number(rating);
        if (!star || star < 1 || star > 5) {
            res.status(400); throw new Error('Rating must be between 1 and 5');
        }

        const book = await Book.findByPk(req.params.id);
        if (!book) { res.status(404); throw new Error('Book not found'); }

        const Order = require('../models/Order');
        // Simple search in JSONB items array for Postgres
        const deliveredOrder = await Order.findOne({
            where: {
                user: req.user.email,
                orderStatus: 'Delivered',
                items: { [Op.contains]: [{ bookId: book.id }] }
            }
        });

        if (!deliveredOrder) {
            res.status(403);
            throw new Error('You can only rate books from your delivered orders');
        }

        const oldCount  = book.ratingCount || 0;
        const oldRating = book.rating      || 0;
        const newCount  = oldCount + 1;
        const newRating = parseFloat(((oldRating * oldCount + star) / newCount).toFixed(2));

        await book.update({
            rating: newRating,
            ratingCount: newCount
        });

        res.json({ rating: newRating, ratingCount: newCount });
    } catch (error) {
        next(error);
    }
};

module.exports = { getAllBooks, getBookById, createBook, updateBook, deleteBook, updateBookStock, getMyBooks, getLowStockBooks, getInventoryValuation, rateBook };
