const Customer = require('../models/Customer');

const normalizeString = (str) => {
  if (!str) return '';
  return str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
};

/**
 * Compare two addresses to check if they are duplicates
 */
const areAddressesEqual = (addr1, addr2) => {
  return normalizeString(addr1.address) === normalizeString(addr2.address) &&
         normalizeString(addr1.pinCode) === normalizeString(addr2.pinCode) &&
         normalizeString(addr1.city) === normalizeString(addr2.city) &&
         normalizeString(addr1.state) === normalizeString(addr2.state);
};

/**
 * Finds a customer profile by tenant and phone number
 */
const findCustomer = async (tenentId, phone) => {
  if (!tenentId || !phone) return null;
  return await Customer.findOne({ tenentId, phone: phone.trim() });
};

/**
 * Saves or updates a shipping address in the customer profile.
 * Implements deduplication, defaults, isDefault selection, and caps address book size at 5.
 */
const saveOrUpdateAddress = async (tenentId, phone, shippingDetails) => {
  if (!tenentId || !phone || !shippingDetails) {
    throw new Error('Missing required arguments to save address');
  }

  const cleanPhone = phone.trim();
  const cleanName = (shippingDetails.name || '').trim();
  const cleanEmail = (shippingDetails.email || '').trim();

  let customer = await Customer.findOne({ tenentId, phone: cleanPhone });

  const newAddressObj = {
    name: cleanName,
    address: (shippingDetails.address || '').trim(),
    pinCode: (shippingDetails.pinCode || '').trim(),
    city: (shippingDetails.city || '').trim(),
    state: (shippingDetails.state || '').trim(),
    country: (shippingDetails.country || 'India').trim(),
    shippingPartner: shippingDetails.shippingPartner ? {
      partner_id: shippingDetails.shippingPartner.id || shippingDetails.shippingPartner.partner_id,
      partner_name: shippingDetails.shippingPartner.name || shippingDetails.shippingPartner.partner_name,
      shipping_cost: shippingDetails.shippingPartner.cost || shippingDetails.shippingPartner.shipping_cost
    } : null,
    isDefault: true, // Default to true for the newly used address
    lastUsedAt: new Date()
  };

  if (!customer) {
    // New customer creation
    customer = new Customer({
      tenentId,
      phone: cleanPhone,
      name: cleanName,
      email: cleanEmail,
      addresses: [newAddressObj]
    });
  } else {
    // Update name/email if provided
    if (cleanName) customer.name = cleanName;
    if (cleanEmail) customer.email = cleanEmail;

    // Reset default flags for existing addresses since the new one will be default
    customer.addresses.forEach(addr => {
      addr.isDefault = false;
    });

    // Check duplicate address
    let existingIndex = -1;
    for (let i = 0; i < customer.addresses.length; i++) {
      if (areAddressesEqual(customer.addresses[i], newAddressObj)) {
        existingIndex = i;
        break;
      }
    }

    if (existingIndex !== -1) {
      // Address already exists: update properties and update lastUsedAt
      const existingAddrObj = customer.addresses[existingIndex].toObject();
      const updatedAddr = {
        ...existingAddrObj,
        name: cleanName,
        shippingPartner: newAddressObj.shippingPartner,
        isDefault: true,
        lastUsedAt: new Date()
      };
      customer.addresses[existingIndex] = updatedAddr;
    } else {
      // Save new address entry
      customer.addresses.push(newAddressObj);
    }

    // Limit address book to a maximum of 5 addresses to prevent MongoDB document bloating
    if (customer.addresses.length > 5) {
      // Sort ascending by lastUsedAt (oldest first)
      customer.addresses.sort((a, b) => new Date(a.lastUsedAt).getTime() - new Date(b.lastUsedAt).getTime());
      // Shift out the oldest
      customer.addresses.shift();
    }

    // Ensure default address flag is correctly isolated
    // Find the newest used address to set as default if none is set
    const hasDefault = customer.addresses.some(a => a.isDefault);
    if (!hasDefault && customer.addresses.length > 0) {
      // Sort descending by lastUsedAt (newest first)
      customer.addresses.sort((a, b) => new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime());
      customer.addresses[0].isDefault = true;
    }
  }

  return await customer.save();
};

module.exports = {
  findCustomer,
  saveOrUpdateAddress
};
