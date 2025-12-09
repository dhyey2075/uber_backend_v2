const dotenv = require('dotenv');
dotenv.config();
const captainModel = require('../models/captain.model');

module.exports.getAddressCoordinated = async (address, language = 'en') => {
    const encodedAddress = encodeURIComponent(address);
    const res = await fetch(`https://api.olamaps.io/places/v1/geocode?address=${encodedAddress}&language=${language}&api_key=${process.env.OLA_API_KEY}`);
    return res;
}

module.exports.getAutoCompleteHelper = async (input, location) => {
    const res = await fetch(`https://api.olamaps.io/places/v1/autocomplete?input=${input}&api_key=${process.env.OLA_API_KEY}`)
    return res
}

module.exports.getDistanceHelper = async (slat, slong, elat, elong) => {
    const res = await fetch(`https://api.olamaps.io/routing/v1/directions/basic?origin=${slat}%2C${slong}&destination=${elat}%2C${elong}&alternatives=false&steps=true&overview=full&language=en&api_key=${process.env.OLA_API_KEY}`, {
        method: "POST"
    })      
    return res;
}

module.exports.getCaptainsInTheRadius = async (lat, lng, radius, vehicleType = null) => {
    // radius in km
    // vehicleType is optional filter

    // Since location is stored as {lat, lng} object, we need to use a different approach
    // We'll find all active captains and filter by distance in JavaScript
    // OR we can use $expr with $geoNear-like calculations
    // For now, let's use a simpler approach with coordinate bounds
    
    const query = {
        status: 'active',
        'location.lat': { $exists: true, $ne: null },
        'location.lng': { $exists: true, $ne: null },
    };

    // Filter by vehicle type if provided
    if (vehicleType) {
        query['vehicle.vehicleType'] = vehicleType;
    }

    // Get all active captains with the vehicle type
    let captains = await captainModel.find(query).select('fullname email vehicle location socketId status');

    // Filter by distance (Haversine formula)
    const filteredCaptains = captains.filter(captain => {
        if (!captain.location || !captain.location.lat || !captain.location.lng) {
            return false;
        }
        
        const R = 6371; // Earth's radius in km
        const dLat = (captain.location.lat - lat) * Math.PI / 180;
        const dLng = (captain.location.lng - lng) * Math.PI / 180;
        const a = 
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat * Math.PI / 180) * Math.cos(captain.location.lat * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distance = R * c;
        
        return distance <= radius;
    });

    return filteredCaptains;
}

module.exports.getReverseGeocodeHelper = async (lat, long, language = 'en') => {
    const latlng = `${lat},${long}`;
    const res = await fetch(`https://api.olamaps.io/places/v1/reverse-geocode?latlng=${latlng}&language=${language}&api_key=${process.env.OLA_API_KEY}`);
    return res;
}