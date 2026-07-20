const socketIO = require('socket.io');
const userModel = require('./models/user.model');
const captainModel = require('./models/captain.model');
const rideModel = require('./models/ride.model');

let io;

function initializeSocket(server) {
  io = socketIO(server, {
    cors: {
      origin: '*'
    }
  });

  io.on('connection', (socket) => {
    console.log('A user connected', socket.id);

    socket.on('addSocketIdToUserDb', async(data) => {
        const { userId, type } = data;
        if(type === 'user'){
            const user = await userModel.findByIdAndUpdate(userId, { socketId: socket.id });
        }
        else{
            const driver = await captainModel.findByIdAndUpdate(userId, { socketId: socket.id, status: 'active' });
        }
        
    });

    socket.on('removeSocketIdFromUserDb', async(data) => {
        const { userId, type } = data;
        if(type === 'user'){
            const user = await userModel.findByIdAndUpdate(userId, { socketId: null });
        }
        else{
            const driver = await captainModel.findByIdAndUpdate(userId, { socketId: null, status: 'inactive', location: null });
        }
    });

    socket.on('update-location-captain', async(data) => {
        const { captainId, location, userSocketId, captainSocketId } = data;

        if(!location || !location.lat || !location.lng){
            return socket.emit('error', {message: 'Invalid Location Data.'})
        }

        // Update captain location in database
        await captainModel.findByIdAndUpdate(captainId, { location: {
            lat: location.lat,
            lng: location.lng,
        },
        captainSocketId: captainSocketId
     });

        // Find active ride for this captain and notify the user
        const activeRide = await rideModel.findOne({ 
            captain: captainId, 
            status: { $in: ['accepted', 'ongoing'] } 
        });

        if (activeRide && activeRide.user) {
            // Get user separately to avoid populate issues
            const rideUser = await userModel.findById(activeRide.user);
            if (rideUser && rideUser.socketId) {
                io.to(rideUser.socketId).emit('captain-location-update', { location });
            }
        } else if (userSocketId) {
            // Fallback to provided userSocketId
            io.to(userSocketId).emit('captain-location-update', { location });
        }

        console.log('Captain Location Updated', { captainId, location });
    });

    socket.on('rideRequest', (data) => {
        const { captainSocketId, ride } = data;
        console.log('Ride Request', data);
        data.ride.otp="";
        io.to(captainSocketId).emit('rideRequestToCaptain', { ride });
        console.log("1 july", ride);
    });

    socket.on('rideAccepted', async (data) => {
        const { userSocketId, ride, captain } = data;
        console.log('Ride Accepted', data); 
        
        try {
            // Get ride document first
            const rideDoc = await rideModel.findById(ride._id);
            if (!rideDoc) {
                console.error('Ride not found:', ride._id);
                return;
            }
            
            // Get user separately to avoid populate issues
            const user = await userModel.findById(rideDoc.user);
            
            // Notify the user with fresh captain data (includes live location)
            if (user && user.socketId) {
                const rideWithOtp = await rideModel.findById(ride._id).select('+otp');
                const captainId = captain?._id || captain?.id || rideDoc.captain;
                const captainDoc = captainId
                    ? await captainModel.findById(captainId).select('fullname email vehicle location socketId status')
                    : captain;
                io.to(user.socketId).emit('rideAcceptedToUser', {
                    ride: rideWithOtp,
                    captain: captainDoc || captain,
                });
            }
            
            // Notify all other captains that this ride is no longer available
            // Find all captains who might have received this ride request
            const allCaptains = await captainModel.find({ 
                status: 'active',
                socketId: { $exists: true, $ne: null }
            });
            
            allCaptains.forEach((cap) => {
                if (cap.socketId && cap.socketId !== captain.socketId) {
                    io.to(cap.socketId).emit('rideRequestCancelToCaptain', { ride: rideDoc });
                }
            });
        } catch (error) {
            console.error('Error in rideAccepted handler:', error);
        }
    });

    socket.on('otp-verify', async(data) => {
        const { rideId, otp, socketId } = data;
        const ride = await rideModel.findById(rideId).select('+otp');
        console.log('OTP Verification:', { rideId, otp, socketId });

        if (!ride) {
            socket.emit('otp-verify-response', { message: 'Invalid OTP' });
            return;
        }
        
        if(otp == ride.otp){
            const updatedRide = await rideModel.findByIdAndUpdate(rideId, { status: 'ongoing' }, { new: true });
            socket.emit('otp-verify-response', { message: 'OTP Verified', ride: updatedRide });

            const rideDoc = await rideModel.findById(rideId);
            const user = rideDoc ? await userModel.findById(rideDoc.user) : null;
            const userSocketId = user?.socketId || socketId;

            if (userSocketId) {
                io.to(userSocketId).emit('otp-verify-response', { message: 'OTP Verified', ride: updatedRide });
            }
        }
        else{
            socket.emit('otp-verify-response', { message: 'Invalid OTP' });
            if (socketId) {
                io.to(socketId).emit('otp-verify-response', { message: 'Invalid OTP' });
            }
            const rideDoc = await rideModel.findById(rideId);
            const user = rideDoc ? await userModel.findById(rideDoc.user) : null;
            if (user?.socketId) {
                io.to(user.socketId).emit('otp-verify-response', { message: 'Invalid OTP' });
            }
        }
    });

    socket.on('rideRequestCancel', async(data) => {
        const { ride, captain } = data;
        console.log("Cancel request to", captain.socketId);
        io.to(captain.socketId).emit('rideRequestCancelToCaptain', { ride });
    });

    socket.on('end-ride', async(data) => {
        const { rideId, captainId } = data;
        const updatedRide = await rideModel.findByIdAndUpdate(rideId, {
            status: 'completed',
            completedAt: new Date(),
        });
        await captainModel.findByIdAndUpdate(captainId, { status: 'active' });

        const rideDoc = await rideModel.findById(rideId);
        const user = rideDoc ? await userModel.findById(rideDoc.user) : null;
        const userSocketId = user?.socketId || data.userSocketId;

        console.log('End Ride', { userSocketId, rideId });

        if (userSocketId) {
            io.to(userSocketId).emit('end-ride-to-user', { ride: updatedRide });
        }
    });

    socket.on('disconnect', () => {
      console.log('A user disconnected', socket.id);
    });
  });
}

function sendMessage(event, data) {
  if (!io) {
    console.warn('Socket not initialized');
    return;
  }
  io.emit(event, data);
}

function sendMessageToSocketId(socketId, message, event){
    if(io){
        io.to(socketId).emit(event, message)
    } else {
        console.log('Socket.io is not initialized')
    }
}

module.exports = { initializeSocket, sendMessage, sendMessageToSocketId };
