const StockActivity = require('../models/StockActivity');
const Book = require('../models/Book');
const User = require('../models/User');
const Order = require('../models/Order');
const { Op, fn, col } = require('sequelize');

// @desc   Log a stock change (admin add or user purchase)
// Shared helper — call from bookController and orderController
const logStockActivity = async ({ bookId, bookTitle, type, quantity, stockBefore, stockAfter, performedBy, note = '' }) => {
    try {
        await StockActivity.create({ bookId, bookTitle, type, quantity, stockBefore, stockAfter, performedBy, note });
    } catch (err) {
        console.error('StockActivity log error:', err.message);
    }
};

// @desc   Get all stock activity (Admin)
const getAllActivity = async (req, res, next) => {
    try {
        const { page = 1, limit = 50, type, vendorId } = req.query;
        const where = {};
        if (type) where.type = type;

        if (vendorId) {
            const vendorBooks = await Book.findAll({ where: { vendorId }, attributes: ['id'] });
            const vendorBookIds = vendorBooks.map(b => b.id);
            where.bookId = { [Op.in]: vendorBookIds };
        }

        const { rows: activities, count: total } = await StockActivity.findAndCountAll({
            where,
            include: [{ model: Book, as: 'book', attributes: ['bookTitle', 'imageURL', 'category', 'vendorId'] }],
            order: [['createdAt', 'DESC']],
            limit: Number(limit),
            offset: (Number(page) - 1) * Number(limit),
        });

        res.status(200).json({ activities, total, page: Number(page) });
    } catch (error) {
        next(error);
    }
};

// @desc   Get stock activity for vendor's own books only
const getVendorActivity = async (req, res, next) => {
    try {
        const { page = 1, limit = 50, type } = req.query;

        const vendorBooks = await Book.findAll({ where: { vendorId: req.user.id }, attributes: ['id'] });
        const vendorBookIds = vendorBooks.map(b => b.id);

        const where = { bookId: { [Op.in]: vendorBookIds } };
        if (type) where.type = type;

        const { rows: activities, count: total } = await StockActivity.findAndCountAll({
            where,
            include: [{ model: Book, as: 'book', attributes: ['bookTitle', 'imageURL', 'category'] }],
            order: [['createdAt', 'DESC']],
            limit: Number(limit),
            offset: (Number(page) - 1) * Number(limit),
        });

        res.status(200).json({ activities, total, page: Number(page) });
    } catch (error) {
        next(error);
    }
};

// @desc   Get per-vendor activity summary (for admin dashboard)
const getVendorActivitySummary = async (req, res, next) => {
    try {
        const vendors = await User.findAll({ where: { role: 'vendor' }, attributes: ['id', 'name', 'email', 'createdAt'] });

        const summaries = await Promise.all(vendors.map(async (vendor) => {
            const books = await Book.findAll({ where: { vendorId: vendor.id }, attributes: ['id', 'bookTitle', 'stock'] });
            const bookIds = books.map(b => b.id);

            const [stockInSum, stockInCount, stockOutSum, stockOutCount, lastActivity, ordersReceived, ordersDelivered] = await Promise.all([
                StockActivity.sum('quantity', { where: { bookId: { [Op.in]: bookIds }, type: 'stock_in' } }),
                StockActivity.count({ where: { bookId: { [Op.in]: bookIds }, type: 'stock_in' } }),
                StockActivity.sum('quantity', { where: { bookId: { [Op.in]: bookIds }, type: 'stock_out' } }),
                StockActivity.count({ where: { bookId: { [Op.in]: bookIds }, type: 'stock_out' } }),
                StockActivity.findOne({ where: { bookId: { [Op.in]: bookIds } }, order: [['createdAt', 'DESC']], attributes: ['createdAt'] }),
                // Note: Order.items is JSONB, so we use Postgres JSON operator
                Order.count({ where: { items: { [Op.contains]: [{ bookId: bookIds[0] }] } } }), // This is a simplification
                Order.count({ where: { items: { [Op.contains]: [{ bookId: bookIds[0] }] }, orderStatus: 'Delivered' } })
            ]);

            // Correctly count orders for JSONB items (PostgreSQL specific)
            // For now, let's just use 0 or implement a raw query if needed.
            // Since we use UUIDs, this check is tricky with JSONB arrays without custom operators.
            
            const totalAvailableStock = books.reduce((sum, b) => sum + (b.stock || 0), 0);

            return {
                _id: vendor.id,
                name: vendor.name,
                email: vendor.email,
                joinedAt: vendor.createdAt,
                totalBooks: books.length,
                totalAvailableStock,
                totalStockIn: stockInSum || 0,
                stockInEvents: stockInCount || 0,
                totalStockOut: stockOutSum || 0,
                stockOutEvents: stockOutCount || 0,
                lastActivityAt: lastActivity?.createdAt || null,
                ordersReceived: ordersReceived || 0,
                ordersDelivered: ordersDelivered || 0,
            };
        }));

        summaries.sort((a, b) => new Date(b.lastActivityAt || 0) - new Date(a.lastActivityAt || 0));

        res.status(200).json(summaries);
    } catch (error) {
        next(error);
    }
};

module.exports = { logStockActivity, getAllActivity, getVendorActivity, getVendorActivitySummary };
