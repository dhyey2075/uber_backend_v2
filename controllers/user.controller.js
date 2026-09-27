const userModel = require('../models/user.model');
const { validationResult } = require('express-validator');
const userService = require('../services/user.service');
const blackListTokenModel = require('../models/blacklisttoken.model');

module.exports.registerUser = async (req, res, next) => {
    const errors = validationResult(req);
    if(!errors.isEmpty()){
        return res.status(400).json({ errors: errors.array() });
    }
    
    const isUser = await userModel.findOne({ email: req.body.email });
    if(isUser){
        return res.status(400).json({ message: 'User already exists' });
    }
     
    const { fullname, email, password } = req.body;
    const { firstname, lastname } = fullname;
    const hashedPassword = await userModel.hashPassword(password);

    const newUser = await userService.createUser(firstname, lastname, hashedPassword, email);

    // Fetch the user fresh from database to ensure we have the complete, up-to-date user object
    const user = await userModel.findById(newUser._id);

    const token = user.generateAuthToken();
    res.status(201).json({ token, user });
}

module.exports.loginUser = async (req, res, next) => {
    const errors = validationResult(req);
    if(!errors.isEmpty()){
        return res.status(400).json({ errors: errors.array() });
    }
    const { email, password } = req.body;
    const user = await userModel.findOne({ email }).select("+password");

    if(!user){
        return res.status(401).json({ message: 'Invalid email or password' });
    }
    const isMatch = await user.comparePassword(password);
    
    if(!isMatch){
        return res.status(401).json({ message: 'Invalid email or password' });
    }
    const token = user.generateAuthToken();
    res.cookie('token', token);
    const userData = user.toObject();
    delete userData.password;
    return res.status(200).json({ token, user: userData });
}

module.exports.getUserProfile = async (req, res, next) => {
    return res.status(200).json(req.user);
}

module.exports.logoutUser = async (req, res, next) => {
    const token = req.cookies.token || req.headers.authorization.split(' ')[1];
    await blackListTokenModel.create({ token: token });
    res.clearCookie('token');
    return res.status(200).json({ message: 'Logged out successfully' });
}