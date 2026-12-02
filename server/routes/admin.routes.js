const express = require('express');
const adminRouter = express.Router();
const { adminregister, adminlogin } = require('../controllers/admin.controller');
const { verifyToken, requireTeacher } = require('../middlewares/auth.middleware');

adminRouter.post('/register', verifyToken, requireTeacher, adminregister);
adminRouter.post('/login', adminlogin);

module.exports = adminRouter;