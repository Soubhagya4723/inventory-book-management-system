const Address = require('../models/Address');

const getUserEmail = (req) => req.user?.email || req.user?.userEmail || req.user?.id;

// GET /api/addresses
const getAddresses = async (req, res, next) => {
    try {
        const email = getUserEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        const addresses = await Address.findAll({
            where: { user: email },
            order: [['isDefault', 'DESC'], ['createdAt', 'DESC']]
        });
        const formatted = addresses.map(addr => ({ ...addr.toJSON(), _id: addr.id }));
        res.status(200).json(formatted);
    } catch (error) { next(error); }
};

// POST /api/addresses
const addAddress = async (req, res, next) => {
    try {
        const email = getUserEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        const { name, street, city, state, zip, country, phone, isDefault } = req.body;
        if (!name || !street || !city || !state || !zip || !phone)
            return res.status(400).json({ error: 'Please provide all required fields' });

        if (isDefault) {
            await Address.update({ isDefault: false }, { where: { user: email } });
        }
        const address = await Address.create({
            user: email, name, street, city, state, zip,
            country: country || 'India', phone,
            isDefault: !!isDefault
        });
        res.status(201).json({ ...address.toJSON(), _id: address.id });
    } catch (error) { next(error); }
};

// PATCH /api/addresses/:id
const updateAddress = async (req, res, next) => {
    try {
        const email = getUserEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        const { name, street, city, state, zip, country, phone, isDefault } = req.body;
        
        const address = await Address.findOne({ where: { id: req.params.id, user: email } });
        if (!address) return res.status(404).json({ error: 'Address not found' });

        if (isDefault) {
            await Address.update({ isDefault: false }, { where: { user: email } });
        }
        
        await address.update({
            name: name ?? address.name,
            street: street ?? address.street,
            city: city ?? address.city,
            state: state ?? address.state,
            zip: zip ?? address.zip,
            country: country ?? address.country,
            phone: phone ?? address.phone,
            isDefault: isDefault !== undefined ? !!isDefault : address.isDefault
        });
        
        res.status(200).json({ ...address.toJSON(), _id: address.id });
    } catch (error) { next(error); }
};

// DELETE /api/addresses/:id
const deleteAddress = async (req, res, next) => {
    try {
        const email = getUserEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        const address = await Address.findOne({ where: { id: req.params.id, user: email } });
        if (!address) return res.status(404).json({ error: 'Address not found' });
        await address.destroy();
        res.status(200).json({ message: 'Address deleted' });
    } catch (error) { next(error); }
};

// PATCH /api/addresses/:id/set-default
const setDefault = async (req, res, next) => {
    try {
        const email = getUserEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        await Address.update({ isDefault: false }, { where: { user: email } });
        const address = await Address.findOne({ where: { id: req.params.id, user: email } });
        if (!address) return res.status(404).json({ error: 'Address not found' });
        await address.update({ isDefault: true });
        res.status(200).json(address);
    } catch (error) { next(error); }
};

module.exports = { getAddresses, addAddress, updateAddress, deleteAddress, setDefault };
