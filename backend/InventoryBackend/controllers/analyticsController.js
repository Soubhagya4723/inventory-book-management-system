const StockActivity = require('../models/StockActivity');
const Order         = require('../models/Order');
const Book          = require('../models/Book');
const { Op, fn, col, literal } = require('sequelize');

// @desc   Full analytics overview for admin dashboard
const getAnalyticsOverview = async (req, res, next) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        // 1. Stock trend
        const stockTrendRaw = await StockActivity.findAll({
            attributes: [
                [fn('DATE', col('createdAt')), 'date'],
                'type',
                [fn('SUM', col('quantity')), 'total']
            ],
            where: { createdAt: { [Op.gte]: thirtyDaysAgo } },
            group: [fn('DATE', col('createdAt')), 'type'],
            order: [[fn('DATE', col('createdAt')), 'ASC']]
        });

        // 2. Category breakdown
        const categoryRaw = await Book.findAll({
            attributes: [
                'category',
                [fn('COUNT', col('id')), 'bookCount'],
                [fn('SUM', col('stock')), 'totalStock'],
                [literal('SUM(price * stock)'), 'retailValue']
            ],
            group: ['category'],
            order: [[fn('COUNT', col('id')), 'DESC']]
        });

        // 3. Low stock books
        const lowStockBooks = await Book.findAll({
            where: literal('stock <= "lowStockThreshold"'),
            attributes: ['bookTitle', 'stock', 'lowStockThreshold', 'category', 'vendorId', 'imageURL'],
            order: [['stock', 'ASC']],
            limit: 20
        });

        // 4. Top sellers (Manual aggregation due to JSONB items)
        const orders = await Order.findAll({
            where: { paymentStatus: 'Succeeded' },
            attributes: ['items']
        });

        const sellerMap = {};
        for (const order of orders) {
            for (const item of order.items) {
                const id = item.bookId;
                if (!sellerMap[id]) {
                    sellerMap[id] = { bookId: id, title: item.title, totalSold: 0, totalRevenue: 0 };
                }
                sellerMap[id].totalSold += item.quantity;
                sellerMap[id].totalRevenue += item.price * item.quantity;
            }
        }

        const topSellersRaw = Object.values(sellerMap)
            .sort((a, b) => b.totalSold - a.totalSold)
            .slice(0, 10);

        const topSellers = await Promise.all(topSellersRaw.map(async (item) => {
            const book = await Book.findByPk(item.bookId, { attributes: ['imageURL', 'bookTitle'] });
            return {
                ...item,
                imageURL: book?.imageURL || '',
                title: item.title || book?.bookTitle || 'Unknown'
            };
        }));

        // Transform stock trend
        const trendMap = {};
        for (const row of stockTrendRaw) {
            const date = row.getDataValue('date');
            if (!trendMap[date]) trendMap[date] = { date, stockIn: 0, stockOut: 0 };
            if (row.type === 'stock_in')  trendMap[date].stockIn  = parseInt(row.getDataValue('total'));
            if (row.type === 'stock_out') trendMap[date].stockOut = parseInt(row.getDataValue('total'));
        }
        const stockTrend = Object.values(trendMap).sort((a, b) => a.date.localeCompare(b.date));

        res.json({ 
            stockTrend, 
            topSellers, 
            categoryBreakdown: categoryRaw.map(c => ({
                category: c.category,
                bookCount: parseInt(c.getDataValue('bookCount')),
                totalStock: parseInt(c.getDataValue('totalStock')),
                retailValue: parseFloat(parseFloat(c.getDataValue('retailValue') || 0).toFixed(2))
            })), 
            lowStockBooks 
        });
    } catch (error) {
        next(error);
    }
};

// @desc   Inventory reports — summary data for the Reports page
const getReportsData = async (req, res, next) => {
    try {
        const [totalBooks, stockAgg, allOrders, monthlyRevenueRaw, categoryRaw, lowStockBooks] = await Promise.all([
            Book.count(),
            Book.findAll({
                attributes: [
                    [fn('SUM', col('stock')), 'totalStock'],
                    [literal('SUM(price * stock)'), 'totalRetailValue'],
                    [literal('SUM("costPrice" * stock)'), 'totalCostValue']
                ]
            }),
            Order.findAll(),
            Order.findAll({
                attributes: [
                    [fn('to_char', col('createdAt'), 'YYYY-MM'), 'month'],
                    [fn('SUM', col('totalAmount')), 'revenue'],
                    [fn('COUNT', col('id')), 'orderCount']
                ],
                where: { paymentStatus: 'Succeeded' },
                group: [fn('to_char', col('createdAt'), 'YYYY-MM')],
                order: [[fn('to_char', col('createdAt'), 'YYYY-MM'), 'DESC']],
                limit: 12
            }),
            Book.findAll({
                attributes: [
                    'category',
                    [fn('COUNT', col('id')), 'bookCount'],
                    [fn('SUM', col('stock')), 'totalStock'],
                    [literal('SUM(price * stock)'), 'retailValue']
                ],
                group: ['category'],
                order: [[fn('COUNT', col('id')), 'DESC']]
            }),
            Book.findAll({
                where: literal('stock <= "lowStockThreshold"'),
                attributes: ['id', 'bookTitle', 'stock', 'lowStockThreshold', 'category', 'vendorId', 'imageURL'],
                order: [['stock', 'ASC']],
                limit: 20
            })
        ]);

        const orderStatusCounts = { Pending: 0, Processing: 0, Shipped: 0, Delivered: 0, Cancelled: 0 };
        let totalRevenue = 0;
        let successfulOrders = 0;
        let platformCommissionTotal = 0;
        let vendorPayoutsTotal = 0;

        const sellerMap = {};

        for (const o of allOrders) {
            if (orderStatusCounts[o.orderStatus] !== undefined) orderStatusCounts[o.orderStatus]++;
            if (o.paymentStatus === 'Succeeded') {
                totalRevenue += o.totalAmount || 0;
                successfulOrders++;
                for (const item of (o.items || [])) {
                    platformCommissionTotal += item.platformFee || 0;
                    vendorPayoutsTotal += item.vendorEarning || 0;
                    
                    const bid = item.bookId;
                    if (!sellerMap[bid]) {
                        sellerMap[bid] = { bookId: bid, title: item.title, totalSold: 0, totalRevenue: 0 };
                    }
                    sellerMap[bid].totalSold += item.quantity || 0;
                    sellerMap[bid].totalRevenue += (item.price * item.quantity) || 0;
                }
            }
        }

        const topSellersRaw = Object.values(sellerMap)
            .sort((a, b) => b.totalSold - a.totalSold)
            .slice(0, 10);

        const topSellers = await Promise.all(topSellersRaw.map(async (item) => {
            const book = await Book.findByPk(item.bookId, { attributes: ['imageURL', 'bookTitle'] });
            return {
                ...item,
                imageURL: book?.imageURL || '',
                title: item.title || book?.bookTitle || 'Unknown'
            };
        }));

        const stockData = stockAgg[0] || { totalStock: 0, totalRetailValue: 0, totalCostValue: 0 };

        res.json({
            summary: {
                totalBooks,
                totalStock: parseInt(stockData.getDataValue('totalStock') || 0),
                totalRetailValue: parseFloat(parseFloat(stockData.getDataValue('totalRetailValue') || 0).toFixed(2)),
                totalCostValue: parseFloat(parseFloat(stockData.getDataValue('totalCostValue') || 0).toFixed(2)),
                potentialProfit: parseFloat((parseFloat(stockData.getDataValue('totalRetailValue') || 0) - parseFloat(stockData.getDataValue('totalCostValue') || 0)).toFixed(2)),
                totalOrders: allOrders.length,
                successfulOrders,
                totalRevenue: parseFloat(totalRevenue.toFixed(2)),
                avgOrderValue: successfulOrders > 0 ? parseFloat((totalRevenue / successfulOrders).toFixed(2)) : 0,
                platformCommissionTotal: parseFloat(platformCommissionTotal.toFixed(2)),
                vendorPayoutsTotal: parseFloat(vendorPayoutsTotal.toFixed(2)),
            },
            orderStatusCounts,
            topSellers,
            categoryBreakdown: categoryRaw.map(c => ({
                category: c.category,
                bookCount: parseInt(c.getDataValue('bookCount')),
                totalStock: parseInt(c.getDataValue('totalStock')),
                retailValue: parseFloat(parseFloat(c.getDataValue('retailValue') || 0).toFixed(2))
            })),
            lowStockBooks: lowStockBooks.map(b => ({ ...b.toJSON(), _id: b.id })),
            monthlyRevenue: monthlyRevenueRaw.map(m => ({
                month: m.getDataValue('month'),
                revenue: parseFloat(m.getDataValue('revenue')),
                orders: parseInt(m.getDataValue('orderCount'))
            })).reverse(),
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { getAnalyticsOverview, getReportsData };
