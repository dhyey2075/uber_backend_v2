const mapsService = require('../services/maps.service');

module.exports.getCoordinates = async (req, res) => {
    try {
        const address = req.query.address;
        const language = req.query.language || 'en';
        
        if (!address) {
            return res.status(400).json({ message: 'Address parameter is required' });
        }
        
        const response = await mapsService.getAddressCoordinated(address, language);
        
        if (!response.ok) {
            return res.status(response.status).json({ message: 'Failed to fetch geocode data' });
        }
        
        const data = await response.json();
        
        if (data.geocodingResults && data.geocodingResults.length > 0) {
            const location = data.geocodingResults[0];
            return res.status(200).json({ 
                name: location.name, 
                address: location.formatted_address, 
                coordinates: location.geometry.location 
            });
        } else {
            return res.status(404).json({ message: 'No results found for the given address' });
        }
    } catch (error) {
        console.error('Error in getCoordinates:', error);
        return res.status(500).json({ message: 'Error fetching geocode data' });
    }
}

module.exports.getAutoComplete = async (req, res) => {
    const {input, location} = req.query;
    const response = await mapsService.getAutoCompleteHelper(input, location);
    const data = await response.json()
    const ret = [];
    for (let i = 0; i < data.predictions.length; i++) {
        const obj = {
            name: data.predictions[i].structured_formatting.main_text,
            address: data.predictions[i].structured_formatting.secondary_text,
            coordinates: data.predictions[i].geometry.location,
            type: data.predictions[i].types[0]
        }
        ret.push(obj);
    }
    return res.status(200).json({ predictions: ret });
}

module.exports.getDistance = async (req, res) => {
    const { slong, slat, elong, elat } = req.query
    try{
        const response = await mapsService.getDistanceHelper(slat, slong, elat, elong);
        const data = await response.json()
        // Return full route data including geometry for polyline
        if (data.routes && data.routes[0]) {
            return res.status(200).json(data.routes[0]);
        }
        const distance = data.routes[0].legs[0]
        return res.status(200).json(distance);
    }
    catch(err){
        return res.status(400).json({message: err.message})
    }
}

module.exports.getReverseGeocode = async (req, res) => {
    try {
        const { lat, long, language } = req.query;
        
        if (!lat || !long) {
            return res.status(400).json({ message: 'Latitude and longitude parameters are required' });
        }
        
        const latNum = parseFloat(lat);
        const longNum = parseFloat(long);
        
        if (isNaN(latNum) || isNaN(longNum)) {
            return res.status(400).json({ message: 'Invalid latitude or longitude values' });
        }
        
        if (latNum < -90 || latNum > 90) {
            return res.status(400).json({ message: 'Latitude must be between -90 and 90' });
        }
        
        if (longNum < -180 || longNum > 180) {
            return res.status(400).json({ message: 'Longitude must be between -180 and 180' });
        }
        
        const response = await mapsService.getReverseGeocodeHelper(latNum, longNum, language || 'en');
        
        if (!response.ok) {
            return res.status(response.status).json({ message: 'Failed to fetch reverse geocode data' });
        }
        
        const data = await response.json();
        
        if (data.status === 'ok' && data.results && data.results.length > 0) {
            const location = data.results[0];
            return res.status(200).json({ 
                name: location.name, 
                address: location.formatted_address, 
                coordinates: location.geometry.location 
            });
        } else {
            return res.status(404).json({ message: 'No results found for the given coordinates' });
        }
    } catch (error) {
        console.error('Error in getReverseGeocode:', error);
        return res.status(500).json({ message: 'Error fetching reverse geocode data' });
    }
}