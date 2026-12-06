import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { userController } from '../controllers/user.controller';

export const userRoutes = Router();

userRoutes.use(authenticate);
userRoutes.get('/me', userController.me);
userRoutes.patch('/me', userController.updateMe);
