const User = require('../models/User');

// @desc    Get all pending vendor applications
const getVendorApplications = async (req, res, next) => {
    try {
        const pending = await User.findAll({
            where: { vendorStatus: 'pending' },
            attributes: { exclude: ['password'] },
            order: [['createdAt', 'DESC']]
        });
        const formattedPending = pending.map(user => ({
            ...user.toJSON(),
            _id: user.id
        }));
        res.status(200).json(formattedPending);
    } catch (error) {
        next(error);
    }
};

// @desc    Get count of pending vendor applications (for badge)
const getPendingCount = async (req, res, next) => {
    try {
        const count = await User.count({ where: { vendorStatus: 'pending' } });
        res.status(200).json({ count });
    } catch (error) {
        next(error);
    }
};

// @desc    Approve a vendor application
const approveVendor = async (req, res, next) => {
    try {
        const user = await User.findByPk(req.params.userId);
        if (!user) { res.status(404); throw new Error('User not found'); }
        if (user.vendorStatus !== 'pending') { res.status(400); throw new Error('No pending vendor application'); }
        
        await user.update({
            role: 'vendor',
            vendorStatus: 'approved'
        });
        
        res.status(200).json({ 
            message: `${user.name} approved as vendor.`, 
            user: { _id: user.id, name: user.name, email: user.email, role: user.role, vendorStatus: user.vendorStatus } 
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Reject a vendor application OR revoke an approved vendor's access
const rejectVendor = async (req, res, next) => {
    try {
        const user = await User.findByPk(req.params.userId);
        if (!user) { res.status(404); throw new Error('User not found'); }
        
        if (user.vendorStatus !== 'pending' && user.vendorStatus !== 'approved') {
            res.status(400); throw new Error('User does not have a pending or active vendor status');
        }
        
        const originalStatus = user.vendorStatus;
        await user.update({
            role: 'user',
            vendorStatus: 'rejected'
        });
        
        const action = originalStatus === 'approved' ? 'revoked' : 'rejected';
        res.status(200).json({ 
            message: `${user.name}'s vendor access ${action}.`, 
            user: { _id: user.id, name: user.name, email: user.email, role: user.role, vendorStatus: user.vendorStatus } 
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get all approved vendors
const getAllVendors = async (req, res, next) => {
    try {
        const vendors = await User.findAll({
            where: { role: 'vendor' },
            attributes: { exclude: ['password'] },
            order: [['createdAt', 'DESC']]
        });
        const formattedVendors = vendors.map(user => ({
            ...user.toJSON(),
            _id: user.id
        }));
        res.status(200).json(formattedVendors);
    } catch (error) {
        next(error);
    }
};

module.exports = { getVendorApplications, getPendingCount, approveVendor, rejectVendor, getAllVendors };
