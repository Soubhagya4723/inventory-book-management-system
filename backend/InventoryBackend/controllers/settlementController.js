const Order      = require('../models/Order');
const Book       = require('../models/Book');
const User       = require('../models/User');
const Settlement = require('../models/Settlement');
const { Op } = require('sequelize');

const PLATFORM_COMMISSION_RATE = 0.10;

// Helper: aggregate vendor earnings from orders
const calcVendorEarnings = async (vendorId) => {
    const vendorBooks = await Book.findAll({ where: { vendorId }, attributes: ['id'] });
    const bookIds = vendorBooks.map(b => b.id);
    if (bookIds.length === 0) return { total: 0, delivered: 0, pending: 0, byMonth: [] };

    // Fetch all orders with successful payment
    const allOrders = await Order.findAll({
        where: { paymentStatus: 'Succeeded' }
    });

    let total = 0, delivered = 0, pending = 0;
    const monthMap = {};

    for (const order of allOrders) {
        const vendorItems = order.items.filter(item => bookIds.includes(item.bookId));
        if (vendorItems.length === 0) continue;

        const vendorTotal = vendorItems.reduce((s, i) => s + (i.vendorEarning || (i.price * i.quantity * 0.9)), 0);
        total += vendorTotal;

        if (order.orderStatus === 'Delivered') delivered += vendorTotal;
        else if (['Pending', 'Processing', 'Shipped'].includes(order.orderStatus)) pending += vendorTotal;

        const month = new Date(order.createdAt).toISOString().slice(0, 7); // YYYY-MM
        if (!monthMap[month]) monthMap[month] = { month, revenue: 0 };
        monthMap[month].revenue += vendorTotal;
    }

    const byMonth = Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month));
    return { total, delivered, pending, byMonth };
};

// @desc   Get earnings summary for all vendors (admin)
const getSettlementSummary = async (req, res, next) => {
    try {
        const vendors = await User.findAll({ where: { role: 'vendor' }, attributes: ['id', 'name', 'email', 'createdAt'] });
        const summaries = await Promise.all(vendors.map(async (vendor) => {
            const earnings = await calcVendorEarnings(vendor.id);
            const settlements = await Settlement.findAll({ where: { vendorId: vendor.id }, order: [['settledAt', 'DESC']] });
            const totalSettled = settlements.reduce((s, st) => s + st.amount, 0);
            return {
                vendorId:       vendor.id,
                name:           vendor.name,
                email:          vendor.email,
                totalEarned:    parseFloat(earnings.total.toFixed(2)),
                delivered:      parseFloat(earnings.delivered.toFixed(2)),
                pending:        parseFloat(earnings.pending.toFixed(2)),
                totalSettled:   parseFloat(totalSettled.toFixed(2)),
                outstanding:    parseFloat((earnings.delivered - totalSettled).toFixed(2)),
                byMonth:        earnings.byMonth,
                settlements,
            };
        }));
        summaries.sort((a, b) => b.outstanding - a.outstanding);
        res.json(summaries);
    } catch (error) {
        next(error);
    }
};

// @desc   Get current vendor's own earnings
const getMyEarnings = async (req, res, next) => {
    try {
        const earnings = await calcVendorEarnings(req.user.id);
        const settlements = await Settlement.findAll({ where: { vendorId: req.user.id }, order: [['settledAt', 'DESC']] });
        const totalSettled = settlements.reduce((s, st) => s + st.amount, 0);
        res.json({
            totalEarned:  parseFloat(earnings.total.toFixed(2)),
            delivered:    parseFloat(earnings.delivered.toFixed(2)),
            pending:      parseFloat(earnings.pending.toFixed(2)),
            totalSettled: parseFloat(totalSettled.toFixed(2)),
            outstanding:  parseFloat((earnings.delivered - totalSettled).toFixed(2)),
            byMonth:      earnings.byMonth,
            settlements,
        });
    } catch (error) {
        next(error);
    }
};

// @desc   Admin marks a vendor as settled for a period
const createSettlement = async (req, res, next) => {
    try {
        const { amount, period, note } = req.body;
        const adminEmail = req.user?.email || 'admin';
        const vendor = await User.findByPk(req.params.vendorId);
        if (!vendor) { res.status(404); throw new Error('Vendor not found'); }

        const settlement = await Settlement.create({
            vendorId: vendor.id,
            vendorName: vendor.name,
            amount: parseFloat(amount),
            period: period || new Date().toISOString().slice(0, 7),
            note: note || '',
            settledBy: adminEmail,
        });
        res.status(201).json(settlement);
    } catch (error) {
        next(error);
    }
};

module.exports = { getSettlementSummary, getMyEarnings, createSettlement };
