const User = require('../models/User');

// @desc   Get all users (Admin)
const getAllUsers = async (req, res, next) => {
    try {
        const users = await User.findAll({
            attributes: { exclude: ['password'] },
            order: [['createdAt', 'DESC']]
        });
        const formattedUsers = users.map(user => ({
            ...user.toJSON(),
            _id: user.id
        }));
        res.status(200).json(formattedUsers);
    } catch (error) {
        next(error);
    }
};

// @desc   Get current logged-in user profile
const getMe = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail;
        const user = await User.findOne({ 
            where: { email: userEmail },
            attributes: { exclude: ['password'] }
        });
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.status(200).json(user);
    } catch (error) {
        next(error);
    }
};

// @desc   Update current user's profile (name, phone)
const updateMe = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail;
        const { name, phone } = req.body;

        if (name !== undefined) {
            if (!name.trim()) return res.status(400).json({ error: 'Name cannot be empty' });
            if (!/^[a-zA-Z\s'-]+$/.test(name.trim()))
                return res.status(400).json({ error: 'Name can only contain letters, spaces, hyphens and apostrophes' });
        }

        if (phone !== undefined && phone !== '') {
            if (!/^\d{10}$/.test(phone))
                return res.status(400).json({ error: 'Phone must be a 10-digit number' });
        }

        const updateData = {};
        if (name  !== undefined) updateData.name  = name.trim();
        if (phone !== undefined) updateData.phone = phone.trim();

        const user = await User.findOne({ where: { email: userEmail } });
        if (!user) return res.status(404).json({ error: 'User not found' });
        
        await user.update(updateData);
        
        // Fetch fresh user without password
        const updatedUser = await User.findByPk(user.id, {
            attributes: { exclude: ['password'] }
        });
        
        res.status(200).json(updatedUser);
    } catch (error) {
        next(error);
    }
};

module.exports = { getAllUsers, getMe, updateMe };
