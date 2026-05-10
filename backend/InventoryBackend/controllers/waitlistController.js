const Waitlist = require('../models/Waitlist');
const Book = require('../models/Book');
const { fn, col, Op } = require('sequelize');

// @desc   Join waitlist for a book
const joinWaitlist = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        const userName  = req.user?.name || '';
        const { bookId } = req.params;

        const [entry, created] = await Waitlist.findOrCreate({
            where: { bookId, userEmail },
            defaults: { userName }
        });
        
        res.status(201).json({ 
            message: created ? 'Added to waitlist' : 'Already on waitlist', 
            entry 
        });
    } catch (error) {
        next(error);
    }
};

// @desc   Leave waitlist for a book
const leaveWaitlist = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        await Waitlist.destroy({ where: { bookId: req.params.bookId, userEmail } });
        res.json({ message: 'Removed from waitlist' });
    } catch (error) {
        next(error);
    }
};

// @desc   Check if current user is on a book's waitlist
const getWaitlistStatus = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        const entry = await Waitlist.findOne({ where: { bookId: req.params.bookId, userEmail } });
        const count = await Waitlist.count({ where: { bookId: req.params.bookId } });
        res.json({ onWaitlist: !!entry, count });
    } catch (error) {
        next(error);
    }
};

// @desc   Get waitlist count for a book (admin / vendor)
const getWaitlistCount = async (req, res, next) => {
    try {
        const count = await Waitlist.count({ where: { bookId: req.params.bookId } });
        res.json({ count });
    } catch (error) {
        next(error);
    }
};

// @desc   Get all books the current user is waitlisted for
const getMyWaitlist = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        const entries = await Waitlist.findAll({
            where: { userEmail },
            include: [{ model: Book, as: 'book', attributes: ['bookTitle', 'imageURL', 'price', 'stock', 'authorName'] }],
            order: [['createdAt', 'DESC']]
        });
        res.json(entries);
    } catch (error) {
        next(error);
    }
};

// @desc   Get waitlist summary for all books (admin / vendor)
const getWaitlistSummary = async (req, res, next) => {
    try {
        const summary = await Waitlist.findAll({
            attributes: [
                'bookId',
                [fn('COUNT', col('id')), 'count'],
                [fn('MAX', col('createdAt')), 'latestAt']
            ],
            group: ['bookId'],
            order: [[fn('COUNT', col('id')), 'DESC']],
            limit: 50
        });
        res.json(summary);
    } catch (error) {
        next(error);
    }
};

module.exports = { joinWaitlist, leaveWaitlist, getWaitlistStatus, getWaitlistCount, getMyWaitlist, getWaitlistSummary };
