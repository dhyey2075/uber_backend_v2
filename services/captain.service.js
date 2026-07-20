const captainModel = require('../models/captain.model');
const rideModel = require('../models/ride.model');
const mongoose = require('mongoose');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getISTDayBounds() {
  const now = new Date();
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const startOfDayIST = new Date(Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0, 0, 0, 0
  ));
  const endOfDayIST = new Date(Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    23, 59, 59, 999
  ));

  return {
    startOfDay: new Date(startOfDayIST.getTime() - IST_OFFSET_MS),
    endOfDay: new Date(endOfDayIST.getTime() - IST_OFFSET_MS),
  };
}

module.exports.createCaptain = async (
    firstname, lastname, password, email, color, plate, capacity, vehicleType
) => {
   if(!firstname || !password || !email || !color || !plate || !capacity || !vehicleType) {
       throw new Error('All fields are required');
   }
    const captain = new captainModel({
         fullname: {
              firstname,
              lastname,
         },
         email,
         password,
         vehicle: {
              color,
              plate,
              capacity,
              vehicleType,
         },
    });
    return captain.save();
};

module.exports.getCaptainTodayStats = async (captainId) => {
  const { startOfDay, endOfDay } = getISTDayBounds();

  const result = await rideModel.aggregate([
    {
      $match: {
        captain: new mongoose.Types.ObjectId(String(captainId)),
        status: 'completed',
        completedAt: { $gte: startOfDay, $lte: endOfDay },
      },
    },
    {
      $group: {
        _id: null,
        totalEarnings: { $sum: '$fare' },
        tripCount: { $sum: 1 },
      },
    },
  ]);

  return {
    earnings: result[0]?.totalEarnings ?? 0,
    trips: result[0]?.tripCount ?? 0,
  };
};
